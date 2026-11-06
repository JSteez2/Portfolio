// AuthPage.jsx
// One form that switches between "Log in" and "Create account".

import { useState } from 'react';
import { api } from '../api.js';

export default function AuthPage({ onLoggedIn }) {
  const [isCreatingAccount, setIsCreatingAccount] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault(); // stop the browser from reloading the page
    setErrorMessage('');
    setIsSubmitting(true);

    try {
      let user;
      if (isCreatingAccount) {
        user = await api.signUp(email, password);
      } else {
        user = await api.logIn(email, password);
      }
      onLoggedIn(user);
    } catch (requestError) {
      setErrorMessage(requestError.message);
    } finally {
      setIsSubmitting(false);
    }
  }

  function switchMode() {
    setIsCreatingAccount(!isCreatingAccount);
    setErrorMessage('');
  }

  return (
    <main className="auth-page">
      <section className="auth-intro">
        <p className="brand-mark">Internship Tracker</p>
        <h1>Every application, follow-up, and interview in one place.</h1>
        <p className="auth-intro-text">
          Log each internship you apply to, move it through the stages, and see your response
          rate and which follow-ups are due this week.
        </p>
      </section>

      <form className="auth-card" onSubmit={handleSubmit}>
        <h2>{isCreatingAccount ? 'Create your account' : 'Welcome back'}</h2>

        <label>
          Email
          <input
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="email"
            required
          />
        </label>

        <label>
          Password
          <input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete={isCreatingAccount ? 'new-password' : 'current-password'}
            minLength={isCreatingAccount ? 8 : undefined}
            required
          />
          {isCreatingAccount && <span className="field-hint">At least 8 characters.</span>}
        </label>

        {errorMessage && (
          <p className="form-error" role="alert">
            {errorMessage}
          </p>
        )}

        <button type="submit" className="button-primary" disabled={isSubmitting}>
          {isSubmitting ? 'Please wait…' : isCreatingAccount ? 'Create account' : 'Log in'}
        </button>

        <p className="auth-switch">
          {isCreatingAccount ? 'Already have an account?' : 'New here?'}{' '}
          <button type="button" className="link-button" onClick={switchMode}>
            {isCreatingAccount ? 'Log in' : 'Create an account'}
          </button>
        </p>
      </form>
    </main>
  );
}
