// The Run page's "Plain pipe as pipe" switch (Owner 23 Dec 2026).
/** The switch on the page: on unless it was turned off. The page writes its state into every Run's support config. */
export const plainPipeSwitchOn = (options) => options?.plainPipeAsPipe !== false;
/** A support config, as the review and the Run read it: only when the page (or a caller) says so. */
export const plainPipeIsOn = (config) => config?.plainPipeAsPipe === true;
