# Домашнее задание: Настраиваем Split-DNS

## Цель и задачи работы
Взять стенд из репозитория [erlong15/vagrant-bind](https://github.com/erlong15/vagrant-bind), добавить ещё один сервер `client2` и завести в зоне `dns.lab` имена:
* `web1` — смотрит на `client1`
* `web2` — смотрит на `client2`

Завести ещё одну зону `newdns.lab` и завести в ней запись:
* `www` — смотрит на обоих клиентов

Настроить **Split-DNS**:
* `client1` — видит обе зоны (`dns.lab` и `newdns.lab`), но в зоне `dns.lab` видит только запись `web1`.
* `client2` — видит только зону `dns.lab` (включая обе записи `web1` и `web2`), но не видит зону `newdns.lab`.

*Примечание:* Настройка выполнена с помощью Ansible на хост-системе **РЕД ОС** с использованием провайдера **VirtualBox** и локального образа **bento/ubuntu-24.04**.

---

## Архитектура стенда

| Роль | Имя хоста | IP-адрес | Видимые зоны и записи |
| :--- | :--- | :--- | :--- |
| DNS-сервер | `ns01` | `192.168.56.10` | Обслуживает представления (`view`) для клиентов |
| Клиент 1 | `client1` | `192.168.56.15` | `web1.dns.lab`, `www.newdns.lab` |
| Клиент 2 | `client2` | `192.168.56.16` | `web1.dns.lab`, `web2.dns.lab` |

---

## Структура проекта

```text
.
├── Vagrantfile                        # Описание ВМ (ns01, client1, client2) с провайдером VirtualBox
└── provisioning/
    ├── playbook.yml                   # Ansible-плейбук для установки и настройки BIND9 и клиентов
    └── templates/
        ├── named.conf.j2              # Основной конфиг BIND9 (без глобальных зон из-за использования view)
        ├── named.conf.options.j2      # Сетевые настройки и ACL для локальной сети 192.168.56.0/24
        ├── named.conf.local.j2        # Описание ACL и представлений (client1_view, client2_view)
        ├── db.dns.lab.client1.j2      # Файл зоны dns.lab для client1 (только web1)
        ├── db.dns.lab.client2.j2      # Файл зоны dns.lab для client2 (web1 и web2)
        └── db.newdns.lab.j2           # Файл зоны newdns.lab (запись www -> оба клиента)
```

---

## Особенности реализации (РЕД ОС + Ubuntu 24.04)

1. **Провайдер и локальный образ (`Vagrantfile`):**
   * Используется локально добавленный бокс `bentoubuntu-24.04`.
   * Использована подсеть `192.168.56.0/24`, разрешенная по умолчанию в VirtualBox 7.x.

2. **Конфигурация BIND9 (`named.conf.local.j2`):**
   * Списки доступа (`acl`) разделяют клиентов по IP-адресам (`192.168.56.15` и `192.168.56.16`).
   * Механизм `view` отдаёт `client1` усеченную зону `dns.lab` и полную `newdns.lab`, а `client2` — полную зону `dns.lab` без доступа к `newdns.lab`.
   * Стандартные зоны (`named.conf.default-zones`) подключены внутри каждого блока `view`, как того требует синтаксис BIND9.

3. **Настройка клиентов (`playbook.yml`):**
   * В Ubuntu 24.04 для резолвинга настроен `systemd-resolved` (`/etc/systemd/resolved.conf`) с указанием `DNS=192.168.56.10` и поисковых доменов `dns.lab newdns.lab`.

---

## Запуск и проверка работы

1. Запустите развертывание стенда:
   ```bash
   vagrant up 
   ```

2. **Проверка на `client1` (`vagrant ssh client1`):**
   ```bash
   dig web1.dns.lab +short      # Вывод: 192.168.56.15
   dig web2.dns.lab +short      # Вывод: пусто (запись скрыта для client1)
   dig www.newdns.lab +short    # Вывод: 192.168.56.15 и 192.168.56.16
   ```

3. **Проверка на `client2` (`vagrant ssh client2`):**
   ```bash
   dig web1.dns.lab +short      # Вывод: 192.168.56.15
   dig web2.dns.lab +short      # Вывод: 192.168.56.16
   dig www.newdns.lab +short    # Вывод: пусто (зона newdns.lab недоступна для client2)
   ```
