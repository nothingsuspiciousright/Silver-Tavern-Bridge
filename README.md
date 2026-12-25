# ✦ Silver Tavern Bridge

**Secure local QR migration from SillyTavern to [Silver Grimoire](https://github.com/nothingsuspiciousright/Silver-Grimoire).**

Серверный плагин для прямого переезда выбранных данных из текущего профиля Tavern в отдельную библиотеку Звёздочки. Не требуется вручную упаковывать и переносить ZIP. Нет облачного ретранслятора или запросов к моделям.

## Quick start (English)

Clone this repository into `SillyTavern/plugins/Silver-Tavern-Bridge`, run `npm ci --omit=dev --ignore-scripts` there, enable `enableServerPlugins: true` in Tavern’s `config.yaml`, and restart. Open `/api/plugins/silver-tavern-bridge/` on your Tavern server. In Grimoire Migration Studio create a TV1 invitation, scan or paste it in the sender, select and preview categories, and explicitly confirm the transfer. Review the received archive in Grimoire before creating a new library. Optionally install this same repository through Tavern’s client extension manager for an in-app shortcut. The sender does not change originals or automatically replace your Grimoire library.

## Установка

Требуется SillyTavern с поддержкой server plugins (проверяется на версии 1.20.1), Node.js 20+ и Silver Grimoire с TV1-приёмником (dev commit `8c92a9e` или новее).

В терминале, **из папки SillyTavern**:

```sh
git clone https://github.com/nothingsuspiciousright/Silver-Tavern-Bridge.git plugins/Silver-Tavern-Bridge
cd plugins/Silver-Tavern-Bridge
npm ci --omit=dev --ignore-scripts
```

В `config.yaml` SillyTavern включи `enableServerPlugins: true`. Перезапусти Tavern. Установку можно проверить, открыв `/api/plugins/silver-tavern-bridge/` **на своём адресе Tavern**, например `http://127.0.0.1:8000/api/plugins/silver-tavern-bridge/`.

Необязательно: чтобы получить кнопку прямо в панели «Расширения», установи тот же URL репозитория через стандартное меню установки клиентских расширений Tavern. Клиентский модуль добавляет только ссылку; для отправки всё равно нужен серверный плагин. Используй только доверенные server plugins и не выставляй Tavern в интернет ради переноса.

## Переезд

1. На принимающем устройстве в Silver Grimoire открой Migration Studio → **Из SillyTavern по Wi-Fi** → **Создать QR для Tavern**.
2. В Tavern открой Silver Tavern Bridge. Сканируй QR, если браузер разрешает камеру (на HTTPS/localhost), либо вставь текстовый код TV1. Можно распознать QR из сохранённого изображения; встроенный jsQR работает локально даже без BarcodeDetector.
3. Выбери категории и нажми **Проверить выбранное**. Посмотри количество файлов и приблизительный размер. Подтверди отправку на показанный локальный адрес. Не передавай секретный QR посторонним.
4. Когда появится «Архив принят и проверен», вернись в Migration Studio и подтверди создание отдельной библиотеки, затем выбери её. Текущая библиотека и данные Tavern не заменяются. После прерывания создай новый QR и повтори.

Перед копированием лучше сохранить настройки и не менять выбранные файлы в Tavern. Приложение проверяет статусы файлов до/после чтения, не импортирует непроверенный архив. Обе машины должны видеть друг друга в локальной сети; Wi-Fi с client isolation, VPN или firewall могут мешать. При необходимости укажи IPv4 принимающего устройства вручную в Grimoire.

## Что переносится

Истории JSONL (включая свайпы), карточки персонажей, портреты и настройки персон, лорбуки, пресеты и совместимые шаблоны, фоны, изображения чатов и явно экспортированные файлы памяти Sola Chronicle. Настройки передаются по перечню полей, используемых миграцией Grimoire. Структурированные ключи/пароли, `secrets.json`, хранилища учётных данных, CSS и другие расширения не копируются. С произвольным текстом карточек, историй и пресетов (в том числе если пользователь сам вставил в него секрет) плагин не пытается угадывать содержимое. Не поддерживаемые получателем форматы отмечаются в его отчёте. Приватные файлы, групповые чаты, темы, произвольные бинарные вложения и browser storage не мигрируются автоматически. Ограничения получателя: 20 000 файлов, 8 GiB, дополнительная проверка форматов и места.

## Безопасность и совместимость

The server plugin uses the authenticated SillyTavern user's own directory, never a caller-provided filesystem path. Preview and send require explicit same-origin consent, and native ST CSRF protection applies. A TV1 invite is consumed by a single encrypted upload. ZIP64 data is streamed through AES-256-GCM; independently HKDF-derived keys authenticate the request and encrypt the archive. No plaintext story content on the LAN, no redirects, no public IP destination, no secret code in URL or logs. Grimoire authenticates and validates the data before activating anything. See the [TV1 protocol](https://github.com/nothingsuspiciousright/Silver-Grimoire/blob/8c92a9ea08cd85cdf348155209f0621e4276364c/docs/tavern-transfer-protocol.md).

## Tests

```sh
npm ci --ignore-scripts
npm test
# Cross-repository test against a checked-out compatible receiver:
SILVER_GRIMOIRE_TEST_ROOT=/path/to/Silver-Grimoire npm test
```

Tests use synthetic data only. Source and target remain separate. Real phone camera and cross-device router behavior must still be verified on each installation.

QR fallback: [jsQR](https://github.com/cozmo/jsQR) (Apache-2.0; bundled dependency, loaded locally).

Native UI smoke (only a separate disposable clone of official SillyTavern; the script launches a new synthetic data directory, never your real account):

```sh
npx playwright install chromium
SILLY_TAVERN_TEST_ROOT=/path/to/isolated/SillyTavern \\
SILVER_GRIMOIRE_TEST_ROOT=/path/to/Silver-Grimoire bash test/native-st-smoke.sh
```
