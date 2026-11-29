# User Docs Pages: Examples

Short verbatim passages of the reference for user docs pages, each cited as
`98fe1681:<path>:<lines>` on the `support/3.7.x` branch. Imitate how they are
built and how they read, not their subjects. Long lines are as written: each
paragraph and list item of a page is a single line.

## A page opening

The title, then two paragraphs saying what the subject is for and how it
works, before any section.

`98fe1681:project-docs/workshop-content/workshop-runtime.md:1-6`

~~~markdown
Workshop Runtime
================

The workshop content can script the steps a user needs to run for a workshop. In some cases you may need to parameterize that content with information from the runtime environment. Data variables in workshop content allow this to a degree, but in some cases you may want to automate this through scripts executed in the workshop container to setup configuration files.

This is possible by supplying setup scripts which are run when the container is started. If necessary you can also run persistent background processes in the container which perform extra work for you while a workshop is being run.
~~~

## A custom resource page opening

The two fixed paragraphs, the untagged command, and a "Note that" paragraph
after them.

`98fe1681:project-docs/custom-resources/workshop-session.md:1-12`

~~~markdown
Workshop Session
================

The ``WorkshopSession`` custom resource defines a workshop session.

The raw custom resource definition for the ``WorkshopSession`` custom resource can be viewed by running:

```
kubectl get crd/workshopsessions.training.educates.dev -o yaml
```

Note that as deployment and use of workshops is now all typically managed via a training portal, there is no need to interact with internal custom resources directly such as ``WorkshopEnvironment``, ``WorkshopSession`` and ``WorkshopRequest`` directly. In other words this resource has become an internal implementation detail of the larger system. For that reason the documentation here may not be completely up to date.
~~~

## A property, its YAML and the sentence after it

A gerund heading, the default behaviour, "If you want to ..., you can set
...", the smallest fragment rooted at `spec:`, then "This will ..." saying
what the setting does.

`98fe1681:project-docs/custom-resources/training-portal.md:416-430`

~~~markdown
Overriding the portal hostname
------------------------------

The default hostname given to the training portal will be the name of the resource with ``-ui`` suffix, followed by the domain specified by the resource, or the default inherited from the configuration of the Educates operator.

If you want to override the generated hostname, you can set ``portal.ingress.hostname``.

```yaml
spec:
  portal:
    ingress:
      hostname: labs
```

This will result in the hostname being ``labs.training.educates.dev``, rather than the default generated name such as ``lab-markdown-sample-ui.training.educates.dev``.
~~~

## A field list

An introducing sentence ending in a colon, then the items, tight and one to a
line, each as "* ``name`` - Description."

`98fe1681:project-docs/custom-resources/workshop-definition.md:87-92`

~~~markdown
Session data variables are the set of data variables which can be used in configuration sections which customize a specific workshop session. The core data variables in this category are:

* ``assets_repository`` - The host name of the workshop environment assets repository when enabled.
* ``cluster_domain`` - The internal domain used by the Kubernetes cluster, usually ``cluster.local``.
* ``config_password`` - A unique random password value for use when accessing the workshop session configuration.
* ``environment_name`` - The name of the workshop environment.
~~~

## A caveat

"Note that" stating the limitation, "This is because" giving the reason, then
what to do instead.

`98fe1681:project-docs/custom-resources/training-portal.md:825`

~~~markdown
Note that Google Analytics is not a reliable way to collect data. This is because individuals or corporate firewalls can block the reporting of Google Analytics data. For more precise statistics, you should use the webhook URL for collecting analytics with a custom data collection platform.
~~~

## A labelled section heading

A label directly above a heading that other pages link to, an underline
exactly as long as the text, and the section opening on what the topic is.

`98fe1681:project-docs/custom-resources/workshop-definition.md:167-171`

~~~markdown
(downloading-workshop-content)=
Downloading workshop content
----------------------------

Workshop content can be downloaded at the time the workshop instance is created with it being overlayed on a selected workshop base image, or the workshop content can be added into a container image built from a workshop base image.
~~~
