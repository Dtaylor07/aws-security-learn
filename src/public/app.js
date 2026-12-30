'use strict';

async function loadCurrentUser() {
  const status = document.querySelector('#auth-status');
  const details = document.querySelector('#user-details');

  try {
    const response = await fetch('/api/profile', {
      credentials: 'same-origin',
      headers: { Accept: 'application/json' }
    });

    if (!response.ok) {
      status.textContent = 'Authentication status: Not signed in';
      details.textContent = 'Sign in using Cognito to view your profile.';
      return;
    }

    const result = await response.json();
    status.textContent = 'Authentication status: Signed in';
    details.textContent = JSON.stringify(result.user, null, 2);
  } catch (error) {
    status.textContent = 'Unable to check authentication status';
    details.textContent = error.message;
  }
}

loadCurrentUser();
