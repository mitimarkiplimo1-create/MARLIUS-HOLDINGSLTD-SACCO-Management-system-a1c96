// Chrome can offer the install before the app has started, so a script in the page head catches it.
export const CATCH_INSTALL = `addEventListener('beforeinstallprompt',function(e){e.preventDefault();window.saccoInstall=e;dispatchEvent(new Event('sacco-install'))});addEventListener('appinstalled',function(){window.saccoInstall=null;dispatchEvent(new Event('sacco-install'))})`;
