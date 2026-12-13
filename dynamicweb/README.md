# Домашнее задание Развертывание веб приложения
## Цель:
Получить практические навыки в настройке инфраструктуры с помощью манифестов и конфигураций;
Отточить навыки использования ansible/vagrant/docker;

## Описание/Пошаговая инструкция выполнения домашнего задания:


### Что нужно сделать?

Варианты стенда:

    nginx + php-fpm (laravel/wordpress) + python (flask/django) + js(react/angular);
    nginx + java (tomcat/jetty/netty) + go + ruby;
    можно свои комбинации.


Реализации на выбор:

    на хостовой системе через конфиги в /etc;
    деплой через docker-compose.

К сдаче принимается:

    vagrant стэнд с проброшенными на локалхост портами
    каждый порт на свой сайт
    через нжинкс

Формат сдачи ДЗ - vagrant + ansible
## Реализация

Проект представляет собой автоматизированное развертывание трех независимых веб-приложений на разных технологических стеках внутри одной виртуальной машины **Ubuntu 24.04 LTS** без использования Docker. 

Вся конфигурация сервисов, виртуальных хостов и системных демонов выполняется автоматически через **Ansible** и размещается в системных директориях `/etc`.

## Стек и архитектура стенда

Единой точкой входа выступает реверс-прокси **Nginx**, который слушает три порта, проброшенных на хостовую машину через Vagrant:

| Внешний порт (Host -> Guest) | Стек / Фреймворк | Бэкенд / Сервер приложений | Внутренний адрес / Сокет | Systemd-сервис |
| :--- | :--- | :--- | :--- | :--- |
| **`8081`** | **Python** (Flask) | Gunicorn | `127.0.0.1:8000` | `python-app.service` |
| **`8082`** | **JavaScript** (Node.js) | Встроенный HTTP-сервер Node | `127.0.0.1:3000` | `node-app.service` |
| **`8083`** | **PHP** (PHP 8.3) | PHP-FPM | `unix:/run/php/php8.3-fpm.sock` | `php8.3-fpm.service` |

## Структура репозитория

```text
.
├── Vagrantfile                 # Конфигурация ВМ Ubuntu 24.04 и проброс портов 8081-8083
├── prov.yml                    # Ansible-плейбук для установки пакетов и настройки сервисов
├── README.md                   # Документация проекта
└── files/
    ├── nginx-multistack.conf   # Конфигурация виртуальных хостов Nginx (/etc/nginx/sites-available/)
    ├── php/
    │   └── index.php           # Приложение на PHP
    ├── python/
    │   └── app.py              # Приложение на Python (Flask)
    └── node/
        └── server.js           # Приложение на Node.js
```

## Инструкция по запуску

1. Запустите виртуальную машину и автоматическую настройку окружения:
   ```bash
   vagrant up
   ```
   *В процессе выполнения Ansible установит `nginx`, `php-fpm`, `python3` (`flask`, `gunicorn`) и `nodejs`, настроит виртуальное окружение Python, создаст systemd-юниты в `/etc/systemd/system/` и применит конфигурацию Nginx в `/etc/nginx/`.*

2. Если в конфигурацию вносились изменения, повторно применить плейбук можно командой:
   ```bash
   vagrant provision
   ```

## Тестирование и проверка работы

### 1. Проверка доступности приложений с хостовой машины

Выполните HTTP-запросы к каждому проброшенному порту через `curl` или откройте адреса в браузере:

* **Python (Flask + Gunicorn):**
  ```bash
  curl http://localhost:8081
  ```
  *Ожидаемый результат:*
  ```text
  Hello from Python Flask (3.12.x) via Gunicorn!
  ```

* **Node.js:**
  ```bash
  curl http://localhost:8082
  ```
  *Ожидаемый результат:*
  ```text
  Hello from Node.js (v18.x.x)!
  ```

* **PHP-FPM:**
  ```bash
  curl http://localhost:8083
  ```
  *Ожидаемый результат:*
  ```text
  Hello from PHP-FPM (8.3.x) on Ubuntu 24.04!
  ```
<img width="554" height="123" alt="AdobeExpressPhotos_34b07e0b20b14465955402410ed579d1_CopyEdited" src="https://github.com/user-attachments/assets/12d792c7-9d34-4234-96a4-e33a6f7c5edf" />

### 2. Проверка статуса служб внутри ВМ

При необходимости можно подключиться к виртуальной машине по SSH и убедиться, что все сервисы активны и добавлены в автозагрузку:

```bash
vagrant ssh
systemctl status nginx php8.3-fpm python-app node-app
```
<img width="1099" height="1296" alt="изображение" src="https://github.com/user-attachments/assets/15f540dc-95f9-4337-adfa-2465a48ed7ac" />

Проверка корректности синтаксиса конфигурации Nginx:
```bash
sudo nginx -t
```
<img width="651" height="61" alt="изображение" src="https://github.com/user-attachments/assets/e84da453-02b0-433c-a692-3512b7ffe31f" />
