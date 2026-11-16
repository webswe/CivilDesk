import type { TranslationKey } from './catalog';

export const achievementTitleKey: Record<string, TranslationKey> = {
  first_task: 'pip.achievement.first_task.title', five_tasks: 'pip.achievement.five_tasks.title',
  ten_tasks: 'pip.achievement.ten_tasks.title', first_focus: 'pip.achievement.first_focus.title',
  three_focus: 'pip.achievement.three_focus.title', ten_focus: 'pip.achievement.ten_focus.title',
  level_five: 'pip.achievement.level_five.title',
};
export const achievementRequirementKey: Record<string, TranslationKey> = {
  first_task: 'pip.achievement.first_task.requirement', five_tasks: 'pip.achievement.five_tasks.requirement',
  ten_tasks: 'pip.achievement.ten_tasks.requirement', first_focus: 'pip.achievement.first_focus.requirement',
  three_focus: 'pip.achievement.three_focus.requirement', ten_focus: 'pip.achievement.ten_focus.requirement',
  level_five: 'pip.achievement.level_five.requirement',
};
export const cosmeticTitleKey: Record<string, TranslationKey> = {
  classic: 'pip.cosmetic.classic.title', berry: 'pip.cosmetic.berry.title', dusk: 'pip.cosmetic.dusk.title',
  sage: 'pip.cosmetic.sage.title', scarf: 'pip.cosmetic.scarf.title', headphones: 'pip.cosmetic.headphones.title',
};
export const cosmeticRequirementKey: Record<string, TranslationKey> = {
  classic: 'pip.cosmetic.classic.requirement', berry: 'pip.cosmetic.berry.requirement',
  dusk: 'pip.cosmetic.dusk.requirement', sage: 'pip.cosmetic.sage.requirement',
  scarf: 'pip.cosmetic.scarf.requirement', headphones: 'pip.cosmetic.headphones.requirement',
};
export const achievementRewardKey: Record<string, TranslationKey> = {
  first_task: 'pip.cosmetic.scarf.title', five_tasks: 'pip.reward.berry',
  ten_tasks: 'pip.reward.dusk', three_focus: 'pip.reward.headphones',
  ten_focus: 'pip.reward.sage', level_five: 'pip.reward.aura',
};
