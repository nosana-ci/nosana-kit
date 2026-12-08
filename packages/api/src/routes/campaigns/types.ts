import type { operations } from '../../client/client-manager/schema.js';

type CampaignResponse =
  operations['getCampaignsBySlug']['responses'][200]['content']['application/json'];

/** A campaign's public page. Dates arrive as ISO strings. */
export type Campaign = Omit<CampaignResponse, 'startsAt' | 'endsAt'> & {
  startsAt: string;
  endsAt: string;
};
/** One question on the registration form. Answers are sent under `key`. */
export type CampaignField = Campaign['fields'][number];
export type CampaignFieldType = CampaignField['type'];

/** The signed-in user's registration, or the checks they still need to pass. */
export type CampaignMe =
  operations['getCampaignsBySlugMe']['responses'][200]['content']['application/json'];
/** Failing a blocking check refuses the registration; failing any other sends it to review. */
export type CampaignCheck = CampaignMe['checks'][number];

export type CampaignRegistration =
  operations['postCampaignsBySlugRegister']['responses'][200]['content']['application/json'];
export type CampaignRegistrationStatus = CampaignRegistration['status'];

export type CampaignRegisterRequest =
  operations['postCampaignsBySlugRegister']['requestBody']['content']['application/json'];
export type CampaignAnswers = CampaignRegisterRequest['answers'];
export type CampaignWallet = NonNullable<CampaignRegisterRequest['wallet']>;
