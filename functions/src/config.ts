import { defineSecret, defineString } from "firebase-functions/params";

/**
 * Settings for the Garmin functions. Secrets live in Secret Manager
 * (`firebase functions:secrets:set NAME`); plain values in functions/.env.<project>.
 * See functions/.env.example.
 */
export const GARMIN_CLIENT_ID = defineString("GARMIN_CLIENT_ID");
/** Must equal, character for character, the redirect URL registered in the Garmin portal. */
export const GARMIN_REDIRECT_URI = defineString("GARMIN_REDIRECT_URI");
/** Where the browser goes after connecting (the app's address). */
export const APP_URL = defineString("APP_URL");

export const GARMIN_CLIENT_SECRET = defineSecret("GARMIN_CLIENT_SECRET");
/** 32 random bytes, base64: seals tokens at rest. */
export const GARMIN_TOKEN_KEY = defineSecret("GARMIN_TOKEN_KEY");
/** Long random string in the push URL given to Garmin, so nobody else can post to it. */
export const GARMIN_PUSH_TOKEN = defineSecret("GARMIN_PUSH_TOKEN");

export const REGION = "europe-west1";
