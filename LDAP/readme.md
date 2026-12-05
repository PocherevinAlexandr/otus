# Домашнее задание: Централизованная аутентификация (LDAP / FreeIPA)

## Цель работы
Развернуть стенд с сервером централизованной аутентификации **FreeIPA** и подключить к нему клиентскую машину с помощью **Vagrant** и **Ansible**, обеспечив работу со включённым межсетевым экраном (`firewalld`) и аутентификацию доменных пользователей по SSH-ключам.

---

## Архитектура стенда

Стенд разворачивается в VirtualBox на базе ОС **AlmaLinux 9** (RHEL-совместимый дистрибутив):

| Имя ВМ | FQDN | IP-адрес | Роль | Ресурсы (RAM / CPU) |
| :--- | :--- | :--- | :--- | :--- |
| `ipa` | `ipa.otus.lan` | `192.168.57.10` | Сервер FreeIPA + DNS + CA | 3072 MB (+2 GB Swap) / 2 vCPU |
| `client1` | `client1.otus.lan` | `192.168.57.11` | Клиент FreeIPA (SSSD) | 1024 MB / 1 vCPU |

* **Домен / Realm:** `otus.lan` / `OTUS.LAN`
* **Учётная запись администратора FreeIPA:** `admin` / `OtusAdmin123!`
* **Тестовый доменный пользователь:** `otus-user` / `OtusUser123!`

---

## Состав репозитория

* `Vagrantfile` — описание виртуальных машин, сетевой конфигурации, создание swap-раздела на сервере, заполнение `/etc/hosts` и запуск Ansible-плейбука.
* `playbook.yml` — Ansible-сценарий для автоматической установки и настройки сервера FreeIPA, подключения клиента, настройки правил `firewalld` и проверки входа по SSH-ключу.
* `README.md` — документация по проекту и инструкция по проверке.

---

## Предварительные требования и запуск

1. На хостовой машине должны быть установлены **VirtualBox**, **Vagrant** и **Ansible**.
2. Запустите развёртывание стенда:
   ```bash
   vagrant up
   ```
   *(Развёртывание ВМ, установка пакетов FreeIPA, инициализация домена, подключение клиента и автоматическая проверка SSH-доступа занимают ~10–12 минут).*

---

## Реализованные задачи (включая дополнительные)

### 1. Сервер FreeIPA (`ipa.otus.lan`)
* Установлены пакеты `freeipa-server` и `freeipa-server-dns`.
* Выполнена автоматическая инициализация домена `otus.lan` (`ipa-server-install --unattended`).
* Создан доменный пользователь `otus-user`, к его учётной записи в LDAP привязан публичный SSH-ключ (`ed25519`).

### 2. Клиент FreeIPA (`client1.otus.lan`)
* Установлены пакеты `freeipa-client`, `sssd`, `oddjob`, `oddjob-mkhomedir`.
* Выполнено подключение к домену (`ipa-client-install --unattended --mkhomedir`) с автоматическим созданием домашних директорий при первом входе пользователя.

### 3. Аутентификация по SSH-ключу (Задание 3\*)
* Публичный ключ пользователя `otus-user` хранится в каталоге FreeIPA и автоматически подтягивается службой SSSD на клиенте (`AuthorizedKeysCommand /usr/bin/sss_ssh_authorizedkeys`).
* В конце выполнения `playbook.yml` автоматически выполняется тестовое подключение с сервера `ipa` на `client1` без ввода пароля:
  ```bash
  ssh -i /root/otus_user_id_ed25519 -o PasswordAuthentication=no otus-user@client1.otus.lan "id && pwd"
  ```

### 4. Работа со включённым Firewall (Задание 4\*\*)
* На обеих виртуальных машинах служба `firewalld` запущена и добавлена в автозагрузку (`enabled`).
* На сервере `ipa.otus.lan` открыты необходимые службы: `ssh`, `http`, `https`, `freeipa-ldap`, `freeipa-ldaps`, `kerberos`, `kpasswd`, `dns`, `ntp`.
* На клиенте `client1.otus.lan` разрешён сервис `ssh`.

---

## Ручная проверка работы стенда

1. **Проверка статуса `firewalld` и открытых портов на сервере:**
   ```bash
   vagrant ssh ipa -c "sudo firewall-cmd --list-all"
   ```
   <img width="981" height="296" alt="1" src="https://github.com/user-attachments/assets/e857001f-ea48-4fc7-890b-129c68219bec" />

2. **Проверка получения информации о доменном пользователе на клиенте:**
   ```bash
   vagrant ssh client1 -c "id otus-user && getent passwd otus-user"
   ```
   <img width="795" height="64" alt="2" src="https://github.com/user-attachments/assets/75fa6d6a-e0cd-4b01-bc40-f58326a0bdfc" />

3. **Проверка входа по SSH-ключу под доменным пользователем:**
   ```bash
   vagrant ssh ipa -c "sudo ssh -i /root/otus_user_id_ed25519 otus-user@client1.otus.lan"
   ```
   При первом входе служба `oddjob-mkhomedir` создаст домашний каталог `/home/otus-user`.
   
<img width="1010" height="37" alt="3" src="https://github.com/user-attachments/assets/a69eb588-ae64-4c3a-ad6a-bed85f5783de" />

4. **Проверка Kerberos-аутентификации на клиенте:**
   ```bash
   vagrant ssh client1 -c 'echo "OtusUser123!" | kinit otus-user && klist'
   ```
   <img width="900" height="142" alt="4" src="https://github.com/user-attachments/assets/c865044a-6f33-4a31-a795-52e699984644" />
