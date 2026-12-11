import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import { AuthProvider } from "./auth";
import { CoverPreviewProvider } from "./components/AnimeCover";
import { MotionConfig } from "motion/react";
import { ThemeProvider } from "./theme";
import "@fontsource-variable/instrument-sans";
import "@fontsource/barlow-condensed/latin-600.css";
import "@fontsource/barlow-condensed/latin-700.css";
import "./styles.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <ThemeProvider><MotionConfig reducedMotion="user"><AuthProvider>
      <BrowserRouter><CoverPreviewProvider><App /></CoverPreviewProvider></BrowserRouter>
    </AuthProvider></MotionConfig></ThemeProvider>
  </React.StrictMode>
);
