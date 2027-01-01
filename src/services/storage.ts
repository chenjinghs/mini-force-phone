import { AGENTS } from '../data/agents';
import { AgentId, AppSettings, CustomAvatarMap, ProviderId } from '../types';

const SETTINGS_KEY = 'm03g_settings_v1';
const AVATARS_KEY = 'm03g_custom_avatars_v1';
const STARS_KEY = 'm03g_energy_stars_v1';

export function loadEnergyStars(): number {
  try {
    const raw = localStorage.getItem(STARS_KEY);
    const n = raw ? Number(raw) : 0;
    return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0;
  } catch {
    return 0;
  }
}

export function saveEnergyStars(stars: number): void {
  try {
    localStorage.setItem(STARS_KEY, String(Math.max(0, Math.floor(stars))));
  } catch {
    // Ignore
  }
}

export function getDefaultVoicesForProvider(provider: ProviderId): Record<AgentId, string> {
  const key = provider === 'siliconflow' ? 'siliconflow' : provider === 'custom' ? 'custom' : 'zhipu';
  return {
    volt: AGENTS.volt.defaultVoices[key],
    sammy: AGENTS.sammy.defaultVoices[key],
    lucy: AGENTS.lucy.defaultVoices[key],
    max: AGENTS.max.defaultVoices[key],
  };
}

export const DEFAULT_SETTINGS: AppSettings = {
  childName: '康康',
  childAge: '5岁半',
  childTraits: ['praise', 'playful'],
  childPersonalityNote: '',
  provider: 'zhipu',
  apiKey: '',
  customBaseUrl: '',
  chatModel: 'glm-4-flash',
  sttModel: 'glm-asr-2512',
  ttsModel: 'glm-tts',
  ttsSpeed: 1.0,
  agentVoices: getDefaultVoicesForProvider('zhipu'),
  delaySeconds: 5,
  maxTurns: 4,
  vadSilenceMs: 1500,
  vadSensitivity: 'medium',
  showSubtitles: true,
  vibrationEnabled: true,
};

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    const migratedName =
      !parsed.childName || parsed.childName === '小特工' ? '康康' : parsed.childName;
    const validTurns = new Set([0, 4, 6, 8]);
    const migratedMaxTurns =
      typeof parsed.maxTurns === 'number' && validTurns.has(parsed.maxTurns)
        ? parsed.maxTurns
        : DEFAULT_SETTINGS.maxTurns;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      childName: migratedName,
      maxTurns: migratedMaxTurns,
      childTraits: Array.isArray(parsed.childTraits)
        ? parsed.childTraits.filter((t): t is string => typeof t === 'string')
        : DEFAULT_SETTINGS.childTraits,
      childPersonalityNote:
        typeof parsed.childPersonalityNote === 'string' ? parsed.childPersonalityNote : '',
      agentVoices: {
        ...DEFAULT_SETTINGS.agentVoices,
        ...(parsed.agentVoices || {}),
      },
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota issues
  }
}

export function loadCustomAvatars(): CustomAvatarMap {
  try {
    const raw = localStorage.getItem(AVATARS_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as CustomAvatarMap;
  } catch {
    return {};
  }
}

export function saveCustomAvatars(avatars: CustomAvatarMap): void {
  try {
    localStorage.setItem(AVATARS_KEY, JSON.stringify(avatars));
  } catch {
    // Ignore storage quota issues
  }
}

/**
 * Compresses an uploaded image file to a crisp 360x360 square JPEG data URL
 * so parent-uploaded character photos fit comfortably in localStorage.
 */
export function compressAvatarFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('读取图片失败'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('解析图片失败'));
      img.onload = () => {
        const size = 360;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('浏览器不支持图片处理'));
          return;
        }
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
