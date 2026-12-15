import {
  GoogleAuthProvider,
  linkWithCredential,
  reauthenticateWithCredential,
  signInWithCredential,
} from "firebase/auth";
import type { GoogleAuthFlows } from "../../src/auth/FirebaseAuthService";

export interface GoogleIdentity {
  sub: string;
  email: string;
  name?: string;
}

let seq = 0;
/** Conta Google de teste que não se repete entre execuções. */
export function uniqueGoogle(name: string, displayName?: string): GoogleIdentity {
  const tag = `${Date.now().toString(36)}${(seq++).toString(36)}`;
  return { sub: `google-${name}-${tag}`, email: `${name.toLowerCase()}.${tag}@gmail.test`, name: displayName };
}

/**
 * Popup do Google trocado por credencial direta: o emulador de Auth aceita um id token
 * Google sem assinatura (JSON), o que não existe no Node para `signInWithPopup`.
 * `identity.current` pode ser trocada no meio do teste.
 */
export function fakeGoogle(first: GoogleIdentity): GoogleAuthFlows & { identity: { current: GoogleIdentity } } {
  const identity = { current: first };
  const credential = () =>
    GoogleAuthProvider.credential(
      JSON.stringify({
        sub: identity.current.sub,
        email: identity.current.email,
        email_verified: true,
        name: identity.current.name,
      }),
    );
  return {
    identity,
    signIn: (auth) => signInWithCredential(auth, credential()),
    reauthenticate: (user) => reauthenticateWithCredential(user, credential()),
    link: (user) => linkWithCredential(user, credential()),
  };
}
