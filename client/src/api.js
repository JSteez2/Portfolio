// api.js
// Every call from the React app to the Express server goes through this file,
// so the fetch details (headers, JSON, error handling) live in one place.

async function sendRequest(method, url, bodyObject) {
  const fetchOptions = {
    method,
    headers: {},
    credentials: 'same-origin', // send the login cookie along
  };

  if (bodyObject !== undefined) {
    fetchOptions.headers['Content-Type'] = 'application/json';
    fetchOptions.body = JSON.stringify(bodyObject);
  }

  const response = await fetch(url, fetchOptions);

  // 204 means "worked, nothing to send back".
  let responseData = null;
  if (response.status !== 204) {
    responseData = await response.json().catch(() => null);
  }

  if (!response.ok) {
    const errorMessage =
      responseData && responseData.error
        ? responseData.error
        : `Request failed with status ${response.status}.`;
    const requestError = new Error(errorMessage);
    requestError.status = response.status;
    requestError.details = responseData ? responseData.details : undefined;
    throw requestError;
  }

  return responseData;
}

export const api = {
  getCurrentUser() {
    return sendRequest('GET', '/api/auth/me');
  },
  signUp(email, password) {
    return sendRequest('POST', '/api/auth/signup', { email, password });
  },
  logIn(email, password) {
    return sendRequest('POST', '/api/auth/login', { email, password });
  },
  logOut() {
    return sendRequest('POST', '/api/auth/logout');
  },

  getApplications(statusFilter, searchText) {
    const queryParameters = new URLSearchParams();
    if (statusFilter && statusFilter !== 'All') {
      queryParameters.set('status', statusFilter);
    }
    if (searchText) {
      queryParameters.set('search', searchText);
    }
    return sendRequest('GET', `/api/applications?${queryParameters.toString()}`);
  },
  getStats() {
    return sendRequest('GET', '/api/applications/stats');
  },
  createApplication(applicationData) {
    return sendRequest('POST', '/api/applications', applicationData);
  },
  updateApplication(applicationId, applicationData) {
    return sendRequest('PUT', `/api/applications/${applicationId}`, applicationData);
  },
  deleteApplication(applicationId) {
    return sendRequest('DELETE', `/api/applications/${applicationId}`);
  },
};
