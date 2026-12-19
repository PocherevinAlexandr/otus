# Домашнее задание Репликация mysql
Цель: Поработать с репликацией MySQL.

## Описание/Пошаговая инструкция выполнения домашнего задания:

Для выполнения домашнего задания используйте методичку

## Что нужно сделать?

В материалах приложены ссылки на вагрант для репликации и дамп базы bet.dmp
Базу развернуть на мастере и настроить так, чтобы реплицировались таблицы:

| bookmaker          |
| competition        |
 market              |
| odds               |
| outcome

## Настроить GTID репликацию

варианты которые принимаются к сдаче

    рабочий вагрантафайл
    скрины или логи SHOW TABLES
    конфиги*

пример в логе изменения строки и появления строки на реплике*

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

### Развертывание стенда
1. Перейдите в директорию проекта:
   ```bash
   cd mysql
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
<img width="1536" height="1428" alt="Без имени" src="https://github.com/user-attachments/assets/9f5635b3-4df6-4726-ac62-5d2f0f5316c2" />

### 2. Проверка передачи данных и записи в бинлог Slave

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
<img width="1106" height="853" alt="Screenshot 2026-12-19 223543_edited" src="https://github.com/user-attachments/assets/bd288e5e-9c6d-476d-8394-4407f153647d" />
