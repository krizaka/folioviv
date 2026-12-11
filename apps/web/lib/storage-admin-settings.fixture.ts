/** The administrator's `storage.*` settings as the tests of the media storage pass them (a provider left on `local`: the environment wins). */
export const STORAGE_ADMIN = {
  provider: "local",
  maxMegabytes: 25,
  signedUrlSeconds: 300,
  endpoint: "",
  region: "",
  bucket: "",
  zone: "",
  prefix: "",
  pullHostname: "",
  publicBaseUrl: "",
} as const;
