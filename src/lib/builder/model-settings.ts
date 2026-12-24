import { supabase } from '@/integrations/supabase/client';

export const CLOUD_MODEL = 'google/gemini-3.8-flash';
export const DEFAULT_OLLAMA_URL = 'http://127.0.0.1:11434';

export type BuilderModelSettings = {
  provider: 'cloud' | 'ollama';
  model_id: string;
  ollama_url: string;
};

export const DEFAULT_MODEL_SETTINGS: BuilderModelSettings = {
  provider: 'cloud',
  model_id: CLOUD_MODEL,
  ollama_url: DEFAULT_OLLAMA_URL,
};

export async function loadModelSettings(): Promise<BuilderModelSettings> {
  const { data, error } = await supabase.from('builder_model_settings').select('provider,model_id,ollama_url').maybeSingle();
  if (error) throw error;
  if (!data) return DEFAULT_MODEL_SETTINGS;
  return {
    provider: data.provider === 'ollama' ? 'ollama' : 'cloud',
    model_id: data.model_id,
    ollama_url: data.ollama_url,
  };
}

export async function saveModelSettings(settings: BuilderModelSettings) {
  const { data: auth } = await supabase.auth.getSession();
  const userId = auth.session?.user.id;
  if (!userId) throw new Error('Please sign in again');
  const { error } = await supabase.from('builder_model_settings').upsert({
    user_id: userId,
    provider: settings.provider,
    model_id: settings.model_id,
    ollama_url: settings.ollama_url,
    updated_at: new Date().toISOString(),
  });
  if (error) throw error;
}
