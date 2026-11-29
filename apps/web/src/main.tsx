import React from "react";
import ReactDOM from "react-dom/client";
import { SyncroPlatformApp, quickMathPlatformGame } from "@syncro/platform-web";
import "./index.css";

const directoryBaseUrl = import.meta.env.VITE_SYNCRO_DIRECTORY_BASE_URL ?? "";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <SyncroPlatformApp
      games={[quickMathPlatformGame]}
      directoryBaseUrl={directoryBaseUrl}
    />
  </React.StrictMode>,
);
