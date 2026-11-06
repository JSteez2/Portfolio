// App.jsx
// The top-level component. On load it asks the server "am I logged in?"
// and then shows either the login page or the dashboard.

import { useEffect, useState } from 'react';
import { api } from './api.js';
import AuthPage from './components/AuthPage.jsx';
import Dashboard from './components/Dashboard.jsx';

export default function App() {
  const [currentUser, setCurrentUser] = useState(null);
  const [isCheckingLogin, setIsCheckingLogin] = useState(true);

  useEffect(() => {
    api
      .getCurrentUser()
      .then((user) => setCurrentUser(user))
      .catch(() => setCurrentUser(null)) // 401 just means "not logged in"
      .finally(() => setIsCheckingLogin(false));
  }, []);

  if (isCheckingLogin) {
    return <p className="page-loading">Loading…</p>;
  }

  if (currentUser === null) {
    return <AuthPage onLoggedIn={setCurrentUser} />;
  }

  return <Dashboard currentUser={currentUser} onLoggedOut={() => setCurrentUser(null)} />;
}
