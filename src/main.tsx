import React from "react";
import { createRoot } from "react-dom/client";
import { setCDNUrl } from "react-sounds";
import App from "./App";

setCDNUrl(`${import.meta.env.BASE_URL}sounds`);

const container = document.getElementById("root");
const root = createRoot(container!);
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
