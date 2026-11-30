const { withStringsXml, AndroidConfig } = require("expo/config-plugins");

/**
 * Nazwa wyświetlana aplikacji na Androidzie — niezależna od pola `name` w app.json.
 *
 * ⚠⚠ DLACZEGO TA WTYCZKA ISTNIEJE
 *
 * Pole `name` w app.json pełni na iOS podwójną rolę: jest nazwą aplikacji ORAZ
 * źródłem nazwy targetu Xcode (`name` → getHackyProjectName() → sanitizedName()).
 * Nie ma osobnego ustawienia na nazwę targetu.
 *
 * Expo 58 zmieniło `sanitizedName()` (doszła normalizacja NFKD), ale krok EAS
 * przypisujący profil provisioningu liczy tę nazwę po staremu. Przy `name`
 * zawierającym „ü" obie reguły dają różny wynik i build iOS pada:
 *
 *   "Fairführer+"  → prebuild tworzy target `Fairfuhrer`,
 *                    a krok podpisujący szuka `Fairfhrer`  ✖
 *   "Fairfhrer+"   → oba kroki dają `Fairfhrer`            ✓
 *
 * Dlatego `name` w app.json musi pozostać wartością bez „ü".
 *
 * Na iOS użytkownik nic nie zauważy, bo `ios.infoPlist.CFBundleDisplayName`
 * ma pierwszeństwo nad `name`. Android takiego nadpisania nie miał —
 * `app_name` w strings.xml brało wartość wprost z `name`, więc pod ikoną
 * pokazałoby się „Fairfhrer+", czyli nazwa wyglądająca na literówkę.
 *
 * Ta wtyczka zamyka tę dziurę: ustawia `app_name` na prawidłową nazwę,
 * dzięki czemu obie platformy pokazują „Fairführer+", a `name` może zostać
 * bezpieczną wartością na stałe — bez ręcznego podmieniania przed buildem.
 *
 * Gdy Expo naprawi niezgodność po swojej stronie, można wrócić do „ü"
 * w `name` i usunąć tę wtyczkę (ale szkody nie czyni).
 */
const ANDROID_APP_NAME = "Fairführer+";

module.exports = function withAndroidAppName(config) {
  return withStringsXml(config, (modConfig) => {
    modConfig.modResults = AndroidConfig.Strings.setStringItem(
      [
        {
          _: ANDROID_APP_NAME,
          $: { name: "app_name", translatable: "false" },
        },
      ],
      modConfig.modResults,
    );
    return modConfig;
  });
};
