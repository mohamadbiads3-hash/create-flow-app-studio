export type Platform = "web" | "android";
export type TemplateId = "blank" | "landing" | "dashboard" | "store";

export const WEB_TEMPLATES: { id: TemplateId; en: string; ar: string }[] = [
  { id: "blank", en: "From scratch", ar: "من الصفر" },
  { id: "landing", en: "Landing page", ar: "صفحة تعريفية" },
  { id: "dashboard", en: "Admin dashboard", ar: "لوحة تحكم" },
  { id: "store", en: "Online store", ar: "متجر إلكتروني" },
];

const pkg = (name: string) =>
  JSON.stringify(
    {
      name,
      private: true,
      version: "0.1.0",
      type: "module",
      scripts: { dev: "vite", build: "tsc -b && vite build", preview: "vite preview" },
      dependencies: { react: "^19.2.0", "react-dom": "^19.2.0" },
      devDependencies: {
        "@tailwindcss/vite": "^4.1.0",
        "@types/react": "^19.2.0",
        "@types/react-dom": "^19.2.0",
        "@vitejs/plugin-react": "^5.0.0",
        tailwindcss: "^4.1.0",
        typescript: "^5.8.0",
        vite: "^7.0.0",
      },
    },
    null,
    2,
  );

const heroByTemplate: Record<TemplateId, string> = {
  blank: `<h1 className="text-4xl font-bold">Your app starts here</h1>
        <p className="mt-3 text-slate-400">Describe what you want and the AI will build it.</p>`,
  landing: `<h1 className="text-5xl font-bold">Launch something great</h1>
        <p className="mt-3 text-slate-400">A clean landing page starter.</p>`,
  dashboard: `<h1 className="text-3xl font-bold">Dashboard</h1>
        <p className="mt-3 text-slate-400">Admin dashboard starter.</p>`,
  store: `<h1 className="text-4xl font-bold">Store</h1>
        <p className="mt-3 text-slate-400">Online store starter.</p>`,
};

export function webTemplate(name: string, template: TemplateId): Record<string, string> {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "app";
  return {
    "package.json": pkg(slug),
    "index.html": `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${name.replace(/</g, "")}</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
`,
    "vite.config.ts": `import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "node:path";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
});
`,
    "tsconfig.json": JSON.stringify(
      {
        compilerOptions: {
          target: "ES2022", lib: ["ES2022", "DOM", "DOM.Iterable"], module: "ESNext", moduleResolution: "bundler",
          jsx: "react-jsx", strict: true, skipLibCheck: true, noEmit: true, baseUrl: ".", paths: { "@/*": ["src/*"] },
        },
        include: ["src"],
      },
      null,
      2,
    ),
    "src/main.tsx": `import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
`,
    "src/index.css": `@import "tailwindcss";

body {
  margin: 0;
  font-family: system-ui, -apple-system, "Segoe UI", sans-serif;
}
`,
    "src/App.tsx": `export default function App() {
  return (
    <main className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-8">
      <div className="text-center">
        ${heroByTemplate[template]}
      </div>
    </main>
  );
}
`,
    "README.md": `# ${name}\n\nGenerated with AI App Builder.\n\n\`\`\`bash\nnpm install\nnpm run dev\n\`\`\`\n`,
  };
}

export function androidTemplate(name: string): Record<string, string> {
  const id = name.toLowerCase().replace(/[^a-z0-9]/g, "") || "app";
  const pkgName = `com.aibuilder.${/^[a-z]/.test(id) ? id : "app" + id}`.slice(0, 60);
  const pkgPath = pkgName.replace(/\./g, "/");
  const label = name.replace(/[<&"]/g, "");
  return {
    "settings.gradle.kts": `pluginManagement {
    repositories { google(); mavenCentral(); gradlePluginPortal() }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories { google(); mavenCentral() }
}
rootProject.name = "${label}"
include(":app")
`,
    "build.gradle.kts": `plugins {
    id("com.android.application") version "8.5.2" apply false
    id("org.jetbrains.kotlin.android") version "1.9.24" apply false
}
`,
    "gradle.properties": `org.gradle.jvmargs=-Xmx2048m
android.useAndroidX=true
kotlin.code.style=official
android.nonTransitiveRClass=true
`,
    "app/build.gradle.kts": `plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "${pkgName}"
    compileSdk = 34
    defaultConfig {
        applicationId = "${pkgName}"
        minSdk = 24
        targetSdk = 34
        versionCode = 1
        versionName = "1.0"
    }
    buildFeatures { compose = true }
    composeOptions { kotlinCompilerExtensionVersion = "1.5.14" }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}

dependencies {
    val composeBom = platform("androidx.compose:compose-bom:2024.06.00")
    implementation(composeBom)
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.activity:activity-compose:1.9.0")
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.ui:ui-tooling-preview")
}
`,
    "app/src/main/AndroidManifest.xml": `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
    <application
        android:label="${label}"
        android:icon="@drawable/ic_launcher"
        android:theme="@android:style/Theme.Material.NoActionBar">
        <activity android:name=".MainActivity" android:exported="true">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>
    </application>
</manifest>
`,
    "app/src/main/res/drawable/ic_launcher.xml": `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp" android:height="108dp"
    android:viewportWidth="108" android:viewportHeight="108">
    <path android:fillColor="#0B1220" android:pathData="M0,0h108v108h-108z" />
    <path android:fillColor="#22D3EE" android:pathData="M54,24L84,54L54,84L24,54Z" />
</vector>
`,
    [`app/src/main/java/${pkgPath}/MainActivity.kt`]: `package ${pkgName}

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            MaterialTheme(colorScheme = darkColorScheme()) {
                Surface(modifier = Modifier.fillMaxSize()) { HomeScreen() }
            }
        }
    }
}

@Composable
fun HomeScreen() {
    var count by remember { mutableStateOf(0) }
    Column(
        modifier = Modifier.fillMaxSize().padding(24.dp),
        verticalArrangement = Arrangement.Center,
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Text("${label}", style = MaterialTheme.typography.headlineMedium)
        Spacer(Modifier.height(16.dp))
        Button(onClick = { count++ }) { Text("Tapped $count times") }
    }
}
`,
    "README.md": `# ${label}\n\nNative Android app (Kotlin + Jetpack Compose).\n\nBuild locally: \`gradle assembleDebug\`\n`,
  };
}

export const ANDROID_WORKFLOW = `name: Build APK
on:
  push:
    branches: ["build-*"]
jobs:
  build:
    runs-on: ubuntu-latest
    timeout-minutes: 30
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-java@v4
        with:
          distribution: temurin
          java-version: "17"
      - uses: gradle/actions/setup-gradle@v4
        with:
          gradle-version: "8.9"
      - name: Assemble debug APK
        run: gradle assembleDebug --no-daemon --stacktrace
      - uses: actions/upload-artifact@v4
        with:
          name: app-debug
          path: app/build/outputs/apk/debug/*.apk
          if-no-files-found: error
`;
