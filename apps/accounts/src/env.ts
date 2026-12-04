import { defineEnvVars } from '@sveltejs/kit/env';

import {
  AdminUserIds,
  AppOrigins,
  AuthSecret,
  CatalogueKey,
  CatalogueUrl,
  CookieDomain,
  DatabaseUrl,
  InternalApiKeys,
  LogLevel,
  PatreonCampaignId,
  PatreonCreatorToken,
  PatreonUrl,
  ProviderCredential,
  SiteUrl,
  StripeApiUrl,
  StripeCurrency,
  StripeSecretKey,
  StripeTaxCode,
  StripeWebhookSecret,
  TestProviderUrl,
} from '#lib/server/config.js';

/** The accounts' environment, validated when the server starts. The migrations read `DATABASE_URL` alone. */
export const variables = defineEnvVars({
  DATABASE_URL: { description: 'The PostgreSQL connection string.', schema: DatabaseUrl },
  LOG_LEVEL: { description: 'debug, info, warn or error; info by default.', schema: LogLevel },
  AUTH_SECRET: {
    description: "Signs the website's cookies and encrypts sign-in providers' tokens: at least 32 random characters.",
    schema: AuthSecret,
  },
  SITE_URL: {
    description: "The accounts' address as visitors reach it, such as https://accounts.example.org.",
    schema: SiteUrl,
  },
  AUTH_GITHUB_ID: {
    description: "The GitHub OAuth app's client id; GitHub is offered only with it.",
    schema: ProviderCredential,
  },
  AUTH_GITHUB_SECRET: { description: "The GitHub OAuth app's client secret.", schema: ProviderCredential },
  AUTH_GOOGLE_ID: {
    description: "The Google OAuth client's id; Google is offered only with it.",
    schema: ProviderCredential,
  },
  AUTH_GOOGLE_SECRET: { description: "The Google OAuth client's secret.", schema: ProviderCredential },
  AUTH_DISCORD_ID: {
    description: "The Discord application's client id; Discord is offered only with it.",
    schema: ProviderCredential,
  },
  AUTH_DISCORD_SECRET: { description: "The Discord application's client secret.", schema: ProviderCredential },
  AUTH_PATREON_ID: {
    description: "The Patreon client's id; Patreon is offered only with it.",
    schema: ProviderCredential,
  },
  AUTH_PATREON_SECRET: { description: "The Patreon client's secret.", schema: ProviderCredential },
  PATREON_CAMPAIGN_ID: {
    description:
      "Mondarth's Patreon campaign: its patrons have access to the services the admins map their tiers to. Without it, Patreon is a way to sign in alone.",
    schema: PatreonCampaignId,
  },
  PATREON_CREATOR_ACCESS_TOKEN: {
    description:
      "The Patreon client's Creator's Access Token, to list the campaign's tiers for the admins to map. Once refreshed, the accounts keep its successor.",
    schema: PatreonCreatorToken,
  },
  PATREON_CREATOR_REFRESH_TOKEN: {
    description: "The Patreon client's Creator's Refresh Token, to refresh the Creator's Access Token.",
    schema: PatreonCreatorToken,
  },
  PATREON_URL: {
    description: "Patreon's address, for the end-to-end tests' stand-in alone. Never set in a deployment.",
    schema: PatreonUrl,
  },
  STRIPE_SECRET_KEY: {
    description:
      'A Stripe restricted key that may write Checkout Sessions, Products and Prices; offers are sold through Stripe only with it.',
    schema: StripeSecretKey,
  },
  STRIPE_WEBHOOK_SECRET: {
    description: "The secret of the accounts' webhook endpoint at Stripe (whsec_…), which signs its events.",
    schema: StripeWebhookSecret,
  },
  STRIPE_TAX_CODE: {
    description:
      "The tax code put on each offer's Stripe Product; txcd_10103000 (software as a service, personal use) by default.",
    schema: StripeTaxCode,
  },
  STRIPE_CURRENCY: {
    description: 'The one currency offers are sold in through Stripe; GBP by default.',
    schema: StripeCurrency,
  },
  STRIPE_API_URL: {
    description: "Stripe's API's address, for the end-to-end tests' stand-in alone. Never set in a deployment.",
    schema: StripeApiUrl,
  },
  ADMIN_USER_IDS: {
    description:
      'The user ids of admins whatever their role, separated by commas, such as the first admin; none by default.',
    schema: AdminUserIds,
  },
  AUTH_TEST_PROVIDER_URL: {
    description: 'A stand-in sign-in provider, for the end-to-end tests alone. Never set in a deployment.',
    schema: TestProviderUrl,
  },
  CATALOGUE_URL: {
    description:
      "The catalogue's address on the deployment's own network, such as http://app:3000, for its internal API: a profile's catalogue data is deleted with it.",
    schema: CatalogueUrl,
  },
  CATALOGUE_KEY: {
    description: "The accounts' key to the catalogue's internal API: one of its INTERNAL_API_KEYS.",
    schema: CatalogueKey,
  },
  INTERNAL_API_KEYS: {
    description:
      'The keys the other applications call the internal API with, separated by commas, each at least 32 random characters; several, so that a key can be rotated.',
    schema: InternalApiKeys,
  },
  COOKIE_DOMAIN: {
    description:
      "The domain the session cookie is set on, so that every application on its subdomains is signed in by it, such as example.org; none, and it is the accounts' host's alone.",
    schema: CookieDomain,
  },
  APP_ORIGINS: {
    description:
      "The other applications' addresses, separated by commas, such as https://catalogue.example.org: visitors are sent back to them once signed in.",
    schema: AppOrigins,
  },
});
