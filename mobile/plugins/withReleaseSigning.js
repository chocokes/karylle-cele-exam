/**
 * Expo config plugin: signs local `assembleRelease`/`bundleRelease` builds with your own upload/release keystore
 * when these environment variables are set (EAS builds ignore this and use EAS-managed credentials):
 *   KARYLLE_KEYSTORE, KARYLLE_KEYSTORE_PASSWORD, KARYLLE_KEY_ALIAS, KARYLLE_KEY_PASSWORD
 */
const { withAppBuildGradle } = require('expo/config-plugins');

const MARKER = '// karylle-release-signing';
const SNIPPET = `
${MARKER}
android {
    signingConfigs {
        karylleRelease {
            if (System.getenv("KARYLLE_KEYSTORE")) {
                storeFile file(System.getenv("KARYLLE_KEYSTORE"))
                storePassword System.getenv("KARYLLE_KEYSTORE_PASSWORD")
                keyAlias System.getenv("KARYLLE_KEY_ALIAS")
                keyPassword System.getenv("KARYLLE_KEY_PASSWORD")
            }
        }
    }
    buildTypes {
        release {
            if (System.getenv("KARYLLE_KEYSTORE")) {
                signingConfig signingConfigs.karylleRelease
            }
        }
    }
}
`;

module.exports = function withReleaseSigning(config) {
  return withAppBuildGradle(config, (cfg) => {
    if (!cfg.modResults.contents.includes(MARKER)) cfg.modResults.contents += SNIPPET;
    return cfg;
  });
};
