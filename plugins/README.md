# Wtyczki konfiguracyjne (config plugins)

## ⚠⚠ `name` w app.json — NIE zmieniaj na „Fairführer+"

W `app.json` jest celowo **`"name": "Fairfhrer+"`** (bez „ü"). To nie literówka.

Pole `name` pełni na iOS podwójną rolę: jest nazwą aplikacji **oraz** źródłem nazwy
targetu Xcode (`name` → `getHackyProjectName()` → `sanitizedName()`). Osobnego
ustawienia na nazwę targetu nie ma.

Expo 58 zmieniło `sanitizedName()` (doszła normalizacja NFKD), ale krok EAS
przypisujący profil provisioningu liczy tę nazwę po staremu:

| `name` | prebuild tworzy | EAS szuka | wynik |
|---|---|---|---|
| `Fairführer+` | `Fairfuhrer` | `Fairfhrer` | ✖ `Could not find target` |
| `Fairfhrer+` | `Fairfhrer` | `Fairfhrer` | ✓ |

**Nazwę widoczną dla użytkownika ustawiają inne pola** — `name` nigdzie się nie
pokazuje:

- iOS → `ios.infoPlist.CFBundleDisplayName`
- Android → `withAndroidAppName.js` (ta wtyczka)

Obie platformy pokazują „Fairführer+".

Gdy Expo naprawi niezgodność, można wrócić do „ü" w `name`; wtyczka szkody nie czyni.

### Powiązane: `EXPO_NO_CAPABILITY_SYNC=1` w eas.json

Profil `production` ustawia tę zmienną, bo po usunięciu Apple Sign-In z aplikacji
EAS próbuje wyłączyć zdolność `APPLE_ID_AUTH` w portalu Apple, a Apple odrzuca
żądanie (`The bundle ... cannot be deleted`). Flaga pomija synchronizację zdolności.

⚠ Skutek: zmiany entitlements **nie trafią** automatycznie do portalu Apple.
Przy dodawaniu nowej zdolności (push notifications, iCloud itp.) trzeba ją włączyć
ręcznie w Apple Developer Console i wygenerować profil od nowa.

## Wtyczki

| plik | co robi |
|---|---|
| `withOptionalHardwareFeatures.js` | oznacza funkcje sprzętowe jako opcjonalne (Google Play nie wyklucza urządzeń) + deklaracje `queries` dla `mailto:`/`tel:` |
| `withAndroidAppName.js` | ustawia `app_name` w `strings.xml` niezależnie od `name` (patrz wyżej) |
