# Настройка GTID-репликации MySQL (Percona Server 8.0) с фильтрацией таблиц

Проект представляет собой автоматизированный стенд на базе **Vagrant** и **Ansible** для развертывания кластера **Percona Server 8.0** (Master — Slave) на ОС Ubuntu 24.04 с включенным режимом **GTID** и частичной репликацией базы данных `bet`.

---

## Состав проекта

* `Vagrantfile` — описание двух виртуальных машин (`master` и `slave`) в приватной сети `192.168.56.0/24` и запуск Ansible-провизии.
* `playbook.yml` — единый Ansible-плейбук для установки Percona Server 8.0, настройки конфигураций, импорта дампа и запуска GTID-репликации.
* `bet.dmp` — исходный дамп базы данных `bet`.

---

## Архитектура стенда

| Роль | Hostname | IP-адрес | `server-id` | Особенности конфигурации |
| :--- | :--- | :--- | :---: | :--- |
| **Master (Source)** | `mysql-master` | `192.168.56.10` | `1` | `gtid-mode = ON`, `binlog_format = ROW`, `log-replica-updates = ON` |
| **Slave (Replica)** | `mysql-slave` | `192.168.56.11` | `2` | `read-only = ON`, `log-replica-updates = ON`, фильтрация таблиц |

### Фильтрация объектов БД `bet`
Из исходного дампа (6 таблиц и 1 представление) на реплику переносятся и реплицируются только 5 целевых таблиц:
* `bookmaker`
* `competition`
* `market`
* `odds`
* `outcome`

Объекты `bet.events_on_demand` и `bet.v_same_event` исключены при снятии дампа (`--ignore-table`) и добавлены в `replicate-ignore-table` в конфигурации реплики.

---

## Требования и запуск

### Предварительные требования
* Установленные **Vagrant**, **VirtualBox** и **Ansible**.
* Коллекция `community.mysql` для Ansible:
  ```bash
  ansible-galaxy collection install community.mysql
  ```

### Развертывание стенда
1. Перейдите в директорию проекта:
   ```bash
   cd mysql-gtid-replication
   ```
2. Запустите виртуальные машины и автоматическую настройку:
   ```bash
   vagrant up
   ```
   *(Для повторного применения плейбука на уже запущенных ВМ используется команда `vagrant provision`.)*

---

## Проверка работы репликации

### 1. Проверка статуса репликации и списка таблиц на Slave
Подключитесь к реплике:
```bash
vagrant ssh slave
```

Проверьте состояние потоков репликации и правила фильтрации:
```sql
sudo mysql -e "SHOW REPLICA STATUS\G"
```
Ожидаемые значения:
* `Replica_IO_Running: Yes`
* `Replica_SQL_Running: Yes`
* `Replicate_Ignore_Table: bet.events_on_demand,bet.v_same_event`
* `Auto_Position: 1`

Проверьте состав таблиц в базе `bet` на реплике (должны отображаться ровно 5 таблиц):
```sql
sudo mysql -e "USE bet; SHOW TABLES;"
```

### 2. Проверка передачи данных и записи в бинлог Slave (задание со `*`)
1. На сервере **Master** (`vagrant ssh master`) вставьте тестовую запись в реплицируемую таблицу:
   ```sql
   sudo mysql -e "INSERT INTO bet.bookmaker (id, bookmaker_name) VALUES (100, 'test_bookmaker');"
   ```
2. На сервере **Slave** (`vagrant ssh slave`) убедитесь, что строка появилась:
   ```sql
   sudo mysql -e "SELECT * FROM bet.bookmaker WHERE id = 100;"
   ```
3. Проверьте запись транзакции с GTID в локальный бинарный лог реплики (работает благодаря `log-replica-updates = ON`):
   ```bash
   sudo mysql -e "SHOW BINARY LOGS;"
   sudo mysqlbinlog -v /var/lib/mysql/mysql-bin.000001 | tail -n 30
   ```
