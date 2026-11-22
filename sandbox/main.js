import "./main.css";
import { setMessages } from "nspect";

setMessages({
  isInvalid: "est invalide",
  isMissing: "est nécessaire",
  isRequired: "est obligatoire",
});

// import "./src/experiment";

import App from "./src/App.svelte";
import { mount } from "svelte";

mount(App, { target: document.getElementById("app") })
