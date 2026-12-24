import { describe, expect, it } from 'vitest';
import { PRO_CAPABILITIES, proGuidance } from '@/lib/builder/pro-capabilities';
describe('pro capabilities', () => {
  it('has thirty capabilities', () => expect(PRO_CAPABILITIES).toHaveLength(30));
  it('keeps Android guidance out of web prompts', () => expect(proGuidance('web')).not.toContain('Material 3'));
  it('keeps Tailwind guidance out of Android prompts', () => expect(proGuidance('android')).not.toContain('HashRouter'));
});
