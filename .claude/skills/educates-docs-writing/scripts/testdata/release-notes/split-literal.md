Version 9.9.9
=============

Bugs Fixed
----------

* When the cluster had no default storage class, the `educates admin platform
  deploy` command would fail. It now uses the storage class the cluster has.
