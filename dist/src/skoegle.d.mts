interface SkoegleConfig {
    /** The app's clientId in skoegle.com's sso_domains collection. */
    clientId: string;
    /** Must match one of the app's redirectUris exactly, e.g. "com.example.app://oauth/callback". */
    redirectUri: string;
    /** Any of "profile", "email", "phone", "role". Default: profile, email. */
    scopes?: string[];
    baseUrl?: string;
}
/** What /api/oauth/userinfo returns. Fields depend on the granted scopes. */
interface SkoegleUser {
    sub: string;
    name?: string;
    given_name?: string;
    family_name?: string;
    picture?: string | null;
    email?: string;
    email_verified?: boolean;
    phone_number?: string | null;
    role?: string;
}
/** Call once at app start, before skoegle.signIn. */
declare function configureSkoegle(options: SkoegleConfig): void;
/** True when the user closed the sign-in sheet or tapped Cancel. */
declare function isSkoegleCancelled(error: any): boolean;
/**
 * Opens Skoegle's sign-in page in the system browser sheet (Chrome Custom
 * Tabs / ASWebAuthenticationSession). The user signs in or signs up there
 * and approves. Returns the user's Skoegle details.
 *
 * The app keeps its own session, so the Skoegle tokens are revoked as soon
 * as the details are read: nothing secret stays on the phone.
 *
 * Throws an error with code "skoegle_cancelled" if the user cancels.
 */
declare function signIn(): Promise<SkoegleUser>;
declare const skoegle: {
    signIn: typeof signIn;
};

export { type SkoegleConfig, type SkoegleUser, configureSkoegle, isSkoegleCancelled, skoegle };
