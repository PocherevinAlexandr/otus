# Домашнее задание: Репликация и резервное копирование PostgreSQL

## Цель работы
Развернуть стенд из трёх виртуальных машин на базе **Ubuntu 24.04** с использованием **Vagrant** и **Ansible**:
1. Настроить потоковую `hot_standby`-репликацию **PostgreSQL 16** между мастером (`node1`) и репликой (`node2`) с использованием слота репликации.
2. Настроить сервер резервного копирования **Barman** (`barman`) с потоковым сбором WAL-файлов через отдельный слот репликации.
3. Проверить работу репликации, создание резервной копии и восстановление базы данных после удаления.

---

## Архитектура стенда

| Роль | Имя хоста | IP-адрес | ОС | ПО |
| :--- | :--- | :--- | :--- | :--- |
| Master (Primary) | `node1` | `192.168.57.11` | Ubuntu 24.04 | PostgreSQL 16 |
| Replica (Hot Standby) | `node2` | `192.168.57.12` | Ubuntu 24.04 | PostgreSQL 16 |
| Backup Server | `barman` | `192.168.57.13` | Ubuntu 24.04 | Barman, PostgreSQL Client 16 |

---

## Структура проекта

```text
.
├── Vagrantfile          # Описание 3 ВМ и запуск Ansible
├── provision.yml        # Единый плейбук настройки PostgreSQL 16, репликации и Barman
├── README.md            # Документация и результаты проверок
└── templates/           # Jinja2-шаблоны конфигурационных файлов
    ├── postgresql.conf.j2
    ├── pg_hba.conf.j2
    ├── pgpass.j2
    ├── barman.conf.j2
    └── node1.conf.j2
```

> **Примечание по PostgreSQL 16:** Начиная с версии PostgreSQL 12 файл `recovery.conf` упразднён. Параметры подключения к мастеру (`primary_conninfo`) и имя слота (`primary_slot_name = 'replica_slot'`) автоматически записываются утилитой `pg_basebackup -R` в файл `/var/lib/postgresql/16/main/postgresql.auto.conf`, а рядом создаётся файл-маркер `standby.signal`.

---

## Запуск стенда

1. Запустить развёртывание виртуальных машин и автоматическую конфигурацию:
   ```bash
   vagrant up
   ```
---

## Результаты проверки

### 1. Проверка потоковой репликации и слотов

**Создание тестовой базы данных и таблицы на `node1`:**
```sql
vagrant ssh node1
sudo -u postgres psql -c "CREATE DATABASE otus_test;"
sudo -u postgres psql -d otus_test -c "CREATE TABLE items (id serial PRIMARY KEY, name text); INSERT INTO items (name) VALUES ('test_row_1'), ('test_row_2');"

# Проверка подключенных реплик (должны быть walreceiver от node2 и barman_receive_wal)
sudo -u postgres psql -x -c "SELECT application_name, client_addr, state, sync_state FROM pg_stat_replication;"

# Проверка слотов репликации (должны быть active = t для replica_slot и barman)
sudo -u postgres psql -c "SELECT slot_name, slot_type, active, restart_lsn FROM pg_replication_slots;"

```

**Статус репликации и слотов на `node1` (`pg_stat_replication` и `pg_replication_slots`):**

<img width="1662" height="451" alt="node1" src="https://github.com/user-attachments/assets/779eb30f-ff40-4651-9e04-470248dd36f0" />

**Проверка данных и режима `hot_standby` на `node2`:**
```sql
vagrant ssh node2
# Проверка данных
sudo -u postgres psql -d otus_test -c "SELECT * FROM items;"

# Проверка режима read-only (должно вернуть t)
sudo -u postgres psql -c "SELECT pg_is_in_recovery();"

# Проверка статуса приёма WAL
sudo -u postgres psql -x -c "SELECT status, sender_host, slot_name FROM pg_stat_wal_receiver;"
```
<img width="1046" height="357" alt="node2" src="https://github.com/user-attachments/assets/8929454a-611e-46c5-becc-ced6d659f7fa" />

---

### 2. Проверка резервного копирования и восстановления через Barman

**Проверка состояния узла и создание бэкапа (`barman check node1` и `barman backup node1`):**
```text
vagrant ssh barman
sudo -u barman barman check node1
sudo -u barman barman backup node1
sudo -u barman barman list-backup node1
```
<img width="1361" height="896" alt="barman" src="https://github.com/user-attachments/assets/05ce06b0-ea0a-4759-bb5b-9b01b29bded0" />

**Пошаговый сценарий восстановления удалённой базы `otus_test` из резервной копии:**

1. Имитация сбоя на мастере (`node1`) — удаление тестовой базы данных и остановка службы PostgreSQL:
   ```bash
   sudo -u postgres psql -c "DROP DATABASE otus_test;"
   sudo systemctl stop postgresql
   ```
2. Подготовка восстановления на сервере `barman` с флагом `--target-immediate` (чтобы остановить проигрывание WAL-журнала на точке завершения бэкапа, до выполнения `DROP DATABASE`):
   ```bash
   sudo -u barman barman recover --target-immediate node1 latest /tmp/pg_restore
   sudo cp -a /tmp/pg_restore /vagrant/pg_restore
   ```
3. Замена каталога данных на `node1`, запуск PostgreSQL и выход из режима паузы восстановления (`pg_wal_replay_resume`):
   ```bash
   sudo rm -rf /var/lib/postgresql/16/main/*
   sudo cp -a /vagrant/pg_restore/* /var/lib/postgresql/16/main/
   sudo chown -R postgres:postgres /var/lib/postgresql/16/main
   sudo chmod 700 /var/lib/postgresql/16/main
   sudo systemctl start postgresql
   sudo -u postgres psql -c "SELECT pg_wal_replay_resume();"
   ```
4. Проверка наличия восстановленной базы `otus_test` и данных в таблице `items`:
   ```text
   sudo -u postgres psql -d otus_test -c "SELECT * FROM items;"
      ```
5. Очистка временных файлов восстановления:
   ```bash
   sudo rm -rf /vagrant/pg_restore (на node1)
   sudo rm -rf /tmp/pg_restore (на barman)
   ```
