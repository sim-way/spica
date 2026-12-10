declare const __SPICA_BUILD_TIMESTAMP__: string;

export const BUILD_TIMESTAMP =
  typeof __SPICA_BUILD_TIMESTAMP__ === "undefined" ? undefined : __SPICA_BUILD_TIMESTAMP__;
