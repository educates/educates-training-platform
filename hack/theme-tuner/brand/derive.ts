// The theme tokens a brand's colours give a Theme of Educates, in its light
// mode and its dark one.

export interface BrandColors {
  // As "#rrggbb", in lower case.
  brandColor: string;
}

// The value of each token, by its name, in the order to write them.
export type TokenValues = Record<string, string>;

export function deriveTokens({ brandColor }: BrandColors): { light: TokenValues; dark: TokenValues } {
  const tokens = { "--educates-color-accent": brandColor };
  return { light: tokens, dark: tokens };
}
