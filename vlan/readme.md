# Домашнее задание: Строим бонды и вланы

## 1. Цель и текст задания
**Цель:** научиться настраивать VLAN и LACP.

**Задачи:**
1. В `Office1` в тестовой подсети появляются серверы с дополнительными интерфейсами и адресами в internal-сети `testLAN`:
   * `testClient1` — `10.10.10.254`
   * `testClient2` — `10.10.10.254`
   * `testServer1` — `10.10.10.1`
   * `testServer2` — `10.10.10.1`
2. Развести хосты по VLAN:
   * `testClient1 <-> testServer1`
   * `testClient2 <-> testServer2`
3. Между `centralRouter` и `inetRouter` «пробросить» 2 линка (общая internal-сеть) и объединить их в бонд, проверить работу с отключением интерфейсов.

**Формат сдачи ДЗ:** `Vagrant + Ansible`.

---

## 2. Структура проекта

```text
.
├── Vagrantfile                 # Описание 6 ВМ, сетевых интерфейсов VirtualBox и встроенного инвентаря Ansible
├── playbook.yml                # Основной плейбук Ansible для генерации конфигураций Netplan
└── templates/
    ├── bond.yaml.j2            # Jinja2-шаблон конфигурации Netplan для бонда (bond0) на роутерах
    └── vlan.yaml.j2            # Jinja2-шаблон конфигурации Netplan для VLAN на тестовых хостах
```

---

## 3. Архитектура и ключевые особенности настройки

1. **Унификация стенда (`Vagrantfile`):**
   * Вместо устаревших образов из методички (`centos/stream8` и `ubuntu/jammy64`) используется единый актуальный образ `bentoubuntu-24.04` с управлением сетью через **Netplan** (`renderer: networkd`) на всех 6 виртуальных машинах.
   * Маршрутизатор `office1Router` исключён, так как по условиям задачи маршрутизация между VLAN не требуется, а тестовые хосты коммутируются напрямую внутри `testLAN`.
   * Переменные хостов (`bond_ip`, `vlan_id`, `vlan_ip`) передаются из `Vagrantfile` через `ansible.host_vars` без использования отдельного inventory-файла.

2. **Сетевая связность в VirtualBox:**
   * **Маршрутизаторы (`inetRouter`, `centralRouter`):** интерфейсы `eth1` и `eth2` подключены к единой внутренней сети (`virtualbox__intnet: "bond_link"`). Поскольку внутренние сети VirtualBox не поддерживают согласование LACP (`802.3ad`), для отказоустойчивости используется режим `active-backup` с параметром `fail-over-mac-policy: active`.
   * **Тестовый стенд (`testClient1/2`, `testServer1/2`):** все 4 хоста подключены интерфейсом `eth1` к общей внутренней сети `testLAN`, а изоляция пар с пересекающимися IP-адресами выполнена с помощью тегирования 802.1Q (`VLAN 10` и `VLAN 20`).
   * Для всех сетевых адаптеров включён неразборчивый режим (`--nicpromisc allow-all`), чтобы гипервизор не блокировал кадры при смене активного MAC-адреса и прохождении VLAN-тегов.

3. **Конфигурация Netplan (`60-bond.yaml` и `60-vlan.yaml`):**
   * Выставлены безопасные права доступа `0600` на конфигурационные файлы `/etc/netplan/*.yaml`.

Пример итоговой конфигурации `/etc/netplan/60-bond.yaml` на `centralRouter`:
```yaml
network:
  version: 2
  renderer: networkd
  ethernets:
    eth1:
      dhcp4: no
    eth2:
      dhcp4: no
  bonds:
    bond0:
      interfaces:
        - eth1
        - eth2
      addresses:
        - 192.168.255.2/30
      parameters:
        mode: active-backup
        fail-over-mac-policy: active
        mii-monitor-interval: 100
```

Пример итоговой конфигурации `/etc/netplan/60-vlan.yaml` на `testClient1`:
```yaml
network:
  version: 2
  renderer: networkd
  ethernets:
    eth1:
      dhcp4: no
  vlans:
    vlan10:
      id: 10
      link: eth1
      addresses:
        - 10.10.10.254/24
```

---

## 4. Запуск и развертывание

1. **Поднятие виртуальных машин и автоматическая настройка через Ansible:**
   ```bash
   vagrant up
   ```

---

## 5. Проверка работоспособности

### 5.1. Проверка VLAN и изоляции хостов

#### Проверка на `testClient1` (VLAN 10)
Подключаемся к `testClient1` (`vagrant ssh testClient1`), проверяем наличие интерфейса `vlan10`, отсутствие `vlan20`, связность с `10.10.10.1` и ARP-таблицу:

```bash
ip -d link show vlan10
ip -d link show vlan20
ping -c 4 10.10.10.1
ip neigh show
```
**Вывод:**
```text
4: vlan10@eth1: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 qdisc noqueue state UP mode DEFAULT group default qlen 1000
    link/ether 08:00:27:c9:cc:11 brd ff:ff:ff:ff:ff:ff promiscuity 0  allmulti 0 minmtu 0 maxmtu 65535
    vlan protocol 802.1Q id 10 <REORDER_HDR> addrgenmode eui64 numtxqueues 1 numrxqueues 1 gso_max_size 65536 gso_max_segs 65535 tso_max_size 65536 tso_max_segs 65535 gro_max_size 65536

Device "vlan20" does not exist.

PING 10.10.10.1 (10.10.10.1) 56(84) bytes of data.
64 bytes from 10.10.10.1: icmp_seq=1 ttl=64 time=2.10 ms
64 bytes from 10.10.10.1: icmp_seq=2 ttl=64 time=1.20 ms
64 bytes from 10.10.10.1: icmp_seq=3 ttl=64 time=0.867 ms
64 bytes from 10.10.10.1: icmp_seq=4 ttl=64 time=0.956 ms

--- 10.10.10.1 ping statistics ---
4 packets transmitted, 4 received, 0% packet loss, time 3006ms
rtt min/avg/max/mdev = 0.867/1.281/2.100/0.488 ms

10.0.2.2 dev eth0 lladdr 52:55:0a:00:02:02 DELAY
10.10.10.1 dev vlan10 lladdr 08:00:27:78:e5:ba STALE
10.0.2.3 dev eth0 lladdr 52:55:0a:00:02:03 STALE
fe80::2 dev eth0 lladdr 52:56:00:00:00:02 router STALE
```

#### Проверка на `testClient2` (VLAN 20)
Аналогичная проверка на `testClient2` (`vagrant ssh testClient2`):

```bash
ip -d link show vlan10
ip -d link show vlan20
ping -c 4 10.10.10.1
ip neigh show
```
**Вывод:**
```text
Device "vlan10" does not exist.

4: vlan20@eth1: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 qdisc noqueue state UP mode DEFAULT group default qlen 1000
    link/ether 08:00:27:af:b8:82 brd ff:ff:ff:ff:ff:ff promiscuity 0  allmulti 0 minmtu 0 maxmtu 65535
    vlan protocol 802.1Q id 20 <REORDER_HDR> addrgenmode eui64 numtxqueues 1 numrxqueues 1 gso_max_size 65536 gso_max_segs 65535 tso_max_size 65536 tso_max_segs 65535 gro_max_size 65536

PING 10.10.10.1 (10.10.10.1) 56(84) bytes of data.
64 bytes from 10.10.10.1: icmp_seq=1 ttl=64 time=2.15 ms
64 bytes from 10.10.10.1: icmp_seq=2 ttl=64 time=0.786 ms
64 bytes from 10.10.10.1: icmp_seq=3 ttl=64 time=1.13 ms
64 bytes from 10.10.10.1: icmp_seq=4 ttl=64 time=0.905 ms

--- 10.10.10.1 ping statistics ---
4 packets transmitted, 4 received, 0% packet loss, time 3004ms
rtt min/avg/max/mdev = 0.786/1.242/2.147/0.536 ms

10.0.2.2 dev eth0 lladdr 52:55:0a:00:02:02 REACHABLE
10.10.10.1 dev vlan20 lladdr 08:00:27:81:8b:8e REACHABLE
fe80::2 dev eth0 lladdr 52:56:00:00:00:02 router STALE
```
*(Разные MAC-адреса для IP `10.10.10.1` в ARP-таблицах — `08:00:27:78:e5:ba` через `vlan10` и `08:00:27:81:8b:8e` через `vlan20` — подтверждают полную изоляцию трафика между парами хостов).*

---

### 5.2. Проверка Bonding и отказоустойчивости (Failover)

1. **Имитация отказа активного линка `eth1` и проверка связности:**
   На `centralRouter` (`vagrant ssh centralRouter`) отключаем интерфейс `eth1`, проверяем пинг до `inetRouter` (`192.168.255.1`) и статус бонда:

   ```bash
   sudo ip link set eth1 down
   ping -c 4 192.168.255.1
   cat /proc/net/bonding/bond0
   ```
   **Вывод:**
   ```text
   PING 192.168.255.1 (192.168.255.1) 56(84) bytes of data.
   64 bytes from 192.168.255.1: icmp_seq=1 ttl=64 time=1.92 ms
   64 bytes from 192.168.255.1: icmp_seq=2 ttl=64 time=0.901 ms
   64 bytes from 192.168.255.1: icmp_seq=3 ttl=64 time=0.736 ms
   64 bytes from 192.168.255.1: icmp_seq=4 ttl=64 time=0.930 ms

   --- 192.168.255.1 ping statistics ---
   4 packets transmitted, 4 received, 0% packet loss, time 3052ms
   rtt min/avg/max/mdev = 0.736/1.121/1.918/0.465 ms

   Ethernet Channel Bonding Driver: v6.8.0-86-generic

   Bonding Mode: fault-tolerance (active-backup) (fail_over_mac active)
   Primary Slave: None
   Currently Active Slave: eth2
   MII Status: up
   MII Polling Interval (ms): 100
   Up Delay (ms): 0
   Down Delay (ms): 0
   Peer Notification Delay (ms): 0

   Slave Interface: eth1
   MII Status: down
   Speed: 1000 Mbps
   Duplex: full
   Link Failure Count: 1
   Permanent HW addr: 08:00:27:d3:83:91
   Slave queue ID: 0

   Slave Interface: eth2
   MII Status: up
   Speed: 1000 Mbps
   Duplex: full
   Link Failure Count: 0
   Permanent HW addr: 08:00:27:b3:eb:41
   Slave queue ID: 0
   ```

2. **Возврат интерфейса `eth1` в работу:**
   Включаем `eth1` обратно и проверяем, что оба линка активны в составе `bond0`:

   ```bash
   sudo ip link set eth1 up
   cat /proc/net/bonding/bond0
   ```
   **Вывод:**
   ```text
   Ethernet Channel Bonding Driver: v6.8.0-86-generic

   Bonding Mode: fault-tolerance (active-backup) (fail_over_mac active)
   Primary Slave: None
   Currently Active Slave: eth2
   MII Status: up
   MII Polling Interval (ms): 100
   Up Delay (ms): 0
   Down Delay (ms): 0
   Peer Notification Delay (ms): 0

   Slave Interface: eth1
   MII Status: up
   Speed: 1000 Mbps
   Duplex: full
   Link Failure Count: 1
   Permanent HW addr: 08:00:27:d3:83:91
   Slave queue ID: 0

   Slave Interface: eth2
   MII Status: up
   Speed: 1000 Mbps
   Duplex: full
   Link Failure Count: 0
   Permanent HW addr: 08:00:27:b3:eb:41
   Slave queue ID: 0
   ```