// Keep pouring/scattering unchanged; compress only the final settling section.
// Duration also matches model.cjs and native APP_GAME_CARE_TICKS at 30Hz.
export const GREEN_CARE_MS=2600;
export function greenCareAge(seconds){
 return seconds<=1.8?seconds:1.8+(seconds-1.8)*1.5;
}
