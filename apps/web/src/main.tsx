import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import "./index.css";
import { App } from "./App";
import { LoginPage } from "./pages/LoginPage";
import { DocumentsPage } from "./pages/DocumentsPage";
import { BoardPage } from "./pages/BoardPage";
import { JoinPage } from "./pages/JoinPage";
import { ViewerPage } from "./pages/ViewerPage";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<App />}>
          <Route index element={<Navigate to="/docs" replace />} />
          <Route path="login" element={<LoginPage />} />
          <Route path="docs" element={<DocumentsPage />} />
          <Route path="b/:id" element={<BoardPage />} />
          <Route path="join/:token" element={<JoinPage />} />
          <Route path="v/:token" element={<ViewerPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  </React.StrictMode>,
);
