> **AI-generated documentation.** This page was initially written by an AI and may be revised manually.

[← Documentation overview](https://github.com/davidsavoie1/nspect#documentation)

# Why NSpect?

Validation rules tend to be shared, while the conditions for accepting a submission depend on the workflow. A profile update can contain just a new display name. Registration needs an email address and a name. The server also needs to check email availability. Keeping those decisions separate lets each workflow reuse the same field rules.

## Define the document spec in a shared module

Put the rules for the full account document in a JavaScript module that both client and server can import. This works with Meteor and with separate frontend and backend builds that share a module or package.

```js
// shared/account.js
export const isEmail = (value) =>
  typeof value === "string" && value.includes("@");

export const accountSpec = {
  profile: {
    name: (name) => typeof name === "string" && name.trim().length > 0,
    email: (email) => isEmail(email) || { code: "account.invalidEmail" },
  },
  preferences: {
    newsletter: (value) => typeof value === "boolean",
  },
};
```

## Use part of the spec in a client form

An email step in a registration form can use the shared spec with a selection mask. The form can require the email and show its validation feedback while the user fills out the rest of the document in other steps.

```js
// client/email-step.js
import { inspector } from "nspect";
import { accountSpec } from "../shared/account.js";

const emailForm = inspector({
  spec: accountSpec,
  required: { profile: { email: true } },
  selection: { profile: { email: true } },
});

const cursor = emailForm.inspect({ profile: { email: "ada@example.com" } });
cursor.valid; // true
cursor("profile.email").error; // undefined
```

The mask limits both value and presence checks to `profile.email`. Without a presence rule, an omitted field skips its value predicate. Once all steps are complete, the client sends the assembled account document to the server for full validation.

## Extend the shared spec on the server

```js
// server/registration.js
import { and, inspect } from "nspect";
import { accountSpec, isEmail } from "../shared/account.js";
import { emailIsAvailable } from "./accounts.js";

const registrationSpec = and(accountSpec, {
  profile: {
    email: async (email) =>
      !isEmail(email) ||
      (await emailIsAvailable(email)) || { code: "account.emailTaken" },
  },
});

export async function validateRegistration(document) {
  return await inspect({
    spec: registrationSpec,
    required: {
      profile: { name: true, email: true },
      preferences: { newsletter: true },
    },
    value: document,
  });
}
```

`and()` builds an extended spec and leaves `accountSpec` intact. The form requires only the email address. The server defines its own presence rules and requires a name, an email address, and an explicit newsletter choice. It also applies both email predicates. Composed predicates can start together, so the server rule checks the email format before making the availability lookup. The shared predicate reports any format failure. [Specifications and predicates](https://github.com/davidsavoie1/nspect/blob/main/docs/specifications-and-predicates.md)

## Return reasons the application can interpret

A predicate signals success with exactly `true`. When email availability fails, the object in the example is preserved in `inspection.error.reason`. The application can resolve `account.emailTaken` against its current locale when it renders the error. A reason can also carry parameters, such as `{ code: "profile.nameTooShort", min: 2 }`. This keeps the same rule usable across forms and languages. Falsy predicate results still signal invalidity and receive a default reason. [Inspection and error results](https://github.com/davidsavoie1/nspect/blob/main/docs/inspection-results.md)

## Inspiration from Clojure Spec

Clojure Spec treats predicates as building blocks and separates the keys a map must contain from the rules for the values at those keys. That separation makes it possible to validate partial maps and reuse attribute rules across contexts. [Clojure Spec rationale](https://clojure.org/about/spec)

Specma brought those ideas to JavaScript. NSpect carries them forward with nested specs that mirror JavaScript values, a separate `required` tree, and `and()` to extend specs with workflow-specific rules. [Specma documentation](https://davidsavoie1.github.io/specma/#/)
