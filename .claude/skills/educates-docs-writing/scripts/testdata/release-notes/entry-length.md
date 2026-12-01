Version 9.9.9
=============

Features Changed
----------------

* When the orphaned timeout is specified for a workshop in the training portal,
  if the browser page has been closed for that period of time the workshop
  session will be terminated. In addition to this behaviour when the orphaned
  timeout is specified, if a browser page is hidden for a period of 3 times the
  orphaned timeout, indicating that the workshop user is not interacting with
  the workshop session, the workshop session will now also be terminated. Thus
  if the orphaned timeout had been set to 5 minutes, the workshop session where
  the browser page had been hidden for 15 minutes will be terminated. Note that
  what constitutes hidden may depend on the web browser.

* Updated Maven version to 3.9.1.
