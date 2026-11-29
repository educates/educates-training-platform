Session Limit
=============

A ``SessionLimit`` sets the lifetime of the workshop sessions of a training portal.

The raw custom resource definition for the ``SessionLimit`` custom resource can be viewed by running:

```
kubectl get crd/sessionlimits.training.educates.dev -o yaml
```

Setting the lifetime
--------------------

To set how long a workshop session lasts, set ``spec.expires``.
