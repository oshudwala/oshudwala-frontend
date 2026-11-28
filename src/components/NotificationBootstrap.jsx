import useBrowserNotifications from '../hooks/useBrowserNotifications';

// Ei component kichu dekhay na, shudhu hook ta chalu kore.
// Eta jokhon page e thakbe, tokhon socket connect hobe.
const NotificationBootstrap = () => {
  useBrowserNotifications();
  return null;
};

export default NotificationBootstrap;
