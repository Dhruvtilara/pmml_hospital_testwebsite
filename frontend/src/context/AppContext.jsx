import { useState, useEffect, useCallback } from "react";
import { AppContext } from "./appContextValue.js";
import * as api from "../api/index.js";

function readStoredUser() {
  try {
    const raw = localStorage.getItem("pmml_user");
    return raw ? JSON.parse(raw) : null;
  } catch {
    localStorage.removeItem("pmml_user");
    return null;
  }
}

export function AppProvider({ children }) {
  const [user, setUser] = useState(readStoredUser);
  const [token, setToken] = useState(() => localStorage.getItem("pmml_token") || null);

  const login = useCallback((userData, jwt) => {
    setUser(userData);
    setToken(jwt);
    localStorage.setItem("pmml_user", JSON.stringify(userData));
    localStorage.setItem("pmml_token", jwt);
  }, []);

  const updateUser = useCallback((userData) => {
    setUser(userData);
    localStorage.setItem("pmml_user", JSON.stringify(userData));
  }, []);

  const logout = useCallback(() => {
    setUser(null);
    setToken(null);
    localStorage.removeItem("pmml_user");
    localStorage.removeItem("pmml_token");
  }, []);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    api
      .getMe(token)
      .then((fresh) => {
        if (!cancelled && fresh?._id) {
          updateUser(fresh);
        }
      })
      .catch((err) => {
        if (!cancelled && (err?.status === 401 || err?.status === 403)) {
          logout();
        }
      });
    return () => {
      cancelled = true;
    };
  }, [token, logout, updateUser]);

  return (
    <AppContext.Provider
      value={{ user, token, login, logout, updateUser, isAuthenticated: !!user }}
    >
      {children}
    </AppContext.Provider>
  );
}
