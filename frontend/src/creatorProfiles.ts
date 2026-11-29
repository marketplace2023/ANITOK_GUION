export const CREATOR_PROFILES = {
  alma: { name: "Anime con Alma", description: "Psicología y reflexión", style: "direct" },
  decodificado: { name: "Anime Decodificado", description: "Seinen, oscuro y crudo", style: "narrator" },
  misheru: { name: "Misheru San", description: "Humor y energía de TikTok", style: "first_person" },
  libre: { name: "Cuarta cuenta", description: "Modo exploración", style: "direct" },
} as const;

export type CreatorProfileId = keyof typeof CREATOR_PROFILES;
export const CREATOR_PROFILE_IDS = ["alma", "decodificado", "misheru", "libre"] as const;
export const QUICK_DURATIONS = [30, 45, 60] as const;
export const DURATIONS = [20, 30, 40, 45, 60, 80, 100] as const;
export const DIALECTS = [["latam", "Latino neutro"], ["mexico", "México"], ["spain", "España"], ["argentina", "Argentina (voseo)"], ["colombia", "Colombia"], ["chile", "Chile"], ["peru", "Perú"]] as const;
export const NARRATIVE_STYLES = [["narrator", "Tercera persona"], ["first_person", "Primera persona"], ["pov", "Punto de vista del espectador"], ["direct", "Directo a cámara"], ["list", "Lista numerada"], ["story_twist", "Minihistoria con giro"], ["dialogue", "Diálogo entre dos voces"]] as const;

export type CreatorPreferences = {
  duration: number;
  dialect: string;
  style: string;
  voiceNotes: string;
  examples: string;
};

export type CreatorSettings = {
  selected: CreatorProfileId;
  profiles: Partial<Record<CreatorProfileId, CreatorPreferences>>;
};

const storageKey = "generator-creator-profiles";

export function creatorPreferences(id: CreatorProfileId, saved?: Partial<CreatorPreferences>): CreatorPreferences {
  const { duration, dialect, style, voiceNotes, examples } = saved ?? {};
  return {
    duration: DURATIONS.find((value) => value === duration) ?? 60,
    dialect: DIALECTS.find(([value]) => value === dialect)?.[0] ?? "latam",
    style: NARRATIVE_STYLES.find(([value]) => value === style)?.[0] ?? CREATOR_PROFILES[id].style,
    voiceNotes: typeof voiceNotes === "string" ? voiceNotes.slice(0, 240) : "",
    examples: typeof examples === "string" ? examples.slice(0, 480) : "",
  };
}

export function loadCreatorSettings(): CreatorSettings {
  const defaults: CreatorSettings = { selected: "alma", profiles: {} };
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? "null") as Partial<CreatorSettings> | null;
    if (saved) {
      defaults.selected = CREATOR_PROFILE_IDS.find((id) => id === saved.selected) ?? defaults.selected;
      for (const id of CREATOR_PROFILE_IDS) {
        if (saved.profiles?.[id]) defaults.profiles[id] = creatorPreferences(id, saved.profiles[id]);
      }
    } else {
      const legacy = JSON.parse(localStorage.getItem("generator-prefs") ?? "null") as { targetChars?: number; dialect?: string; style?: string } | null;
      if (legacy) {
        defaults.profiles.libre = creatorPreferences("libre", {
          duration: typeof legacy.targetChars === "number" ? Math.round(legacy.targetChars / 15) : undefined,
          dialect: legacy.dialect,
          style: legacy.style,
        });
      }
    }
  } catch { /* el generador funciona sin almacenamiento */ }
  return defaults;
}

export function saveCreatorSettings(settings: CreatorSettings) {
  try { localStorage.setItem(storageKey, JSON.stringify(settings)); } catch { /* sin almacenamiento */ }
}
