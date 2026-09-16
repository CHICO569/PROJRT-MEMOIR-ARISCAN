/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_KEY: string
  readonly VITE_OTHER_VARIABLE?: string
  // ajoute ici toutes tes variables d'environnement commençant par VITE_
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
