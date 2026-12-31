Workshop Runtime
================

The workshop content can script the steps a user needs to run for a workshop. In some cases you may need to parameterize that content with information from the runtime environment. Data variables in workshop content allow this to a degree, but in some cases you may want to automate this through scripts executed in the workshop container to setup configuration files.

This is possible by supplying setup scripts which are run when the container is started. If necessary you can also run persistent background processes in the container which perform extra work for you while a workshop is being run.

Pre-defined environment variables
---------------------------------

When creating the workshop content, you can use data variables to automatically insert values corresponding to the specific workshop session or environment. Examples are the name of the workshop session, the ingress domain when creating an ingress route, and the name of the Kubernetes namespace associated with a workshop session.

These data variables could be used to display a YAML/JSON resource file in the workshop content with values automatically filled out. You could also have executable commands which have the data variables substituted with values given as arguments to the commands.

For commands run in the shell environment, a number of pre-defined environment variables are also available which could be referenced directly.

Key environment variables are:

* ``INGRESS_DOMAIN`` - The domain which should be used in the any generated hostname of ingress routes for exposing applications.
* ``INGRESS_PROTOCOL`` - The protocol (http/https) that is used for ingress routes which are created for workshops.
* ``PLATFORM_ARCH`` - The CPU architecture the workshop container is running on, ``amd64`` or ``arm64``.
* ``SESSION_HOSTNAME`` - The host name of the workshop session instance.
* ``SESSION_ID`` - The short identifier for the workshop session. Is only unique in the context of the associated workshop environment.
* ``SESSION_NAME`` - The name of the workshop session. Is unique within the context of the Kubernetes cluster the workshop session is hosted in.
* ``SESSION_NAMESPACE`` - When session has access to a shared Kubernetes cluster, the name of the namespace the workshop instance is linked to and into which any deployed applications will run.
* ``SESSION_URL`` - The full URL for accessing the workshop session instance dashboard.
* ``TRAINING_PORTAL`` - The name of the training portal the workshop is being hosted by.
* ``WORKSHOP_ALIAS`` - The name the training portal offers the workshop under. This is the ``alias`` given to the workshop in the ``TrainingPortal``, or the same as ``WORKSHOP_NAME`` when it has none.
* ``WORKSHOP_NAMESPACE`` - The name of the namespace used for the workshop environment.
* ``WORKSHOP_NAME`` - The name of the ``Workshop`` resource for the workshop.

Note that ``SESSION_NAME`` was only added in Educates version 2.6.0. In prior versions ``SESSION_NAMESPACE`` was used as a general identifier for the name of the session when in practice it identified the name of the namespace the workshop instance had access to when it was able to make use of the same Kubernetes cluster the workshop instance was deployed to. Since Educates supports configurations where there is no access to a Kubernetes cluster, or a distinct Kubernetes cluster was used with full admin access, the naming made no sense so ``SESSION_NAME`` was added. As such, if needing an identifier for the name of the session, use ``SESSION_NAME``. Only use ``SESSION_NAMESPACE`` when needing to refer to the actual namespace in a Kubernetes cluster which the session may be associated with. Although the values of each are currently the same, in the future ``SESSION_NAMESPACE`` will at some point start to be set to an empty string when there is no associated Kubernetes namespace.

Instead of having an executable command in the workshop content use:

~~~text
```execute
kubectl get all -n {{< param session_namespace >}}
```
~~~

with the value of the session namespace filled out when the page is rendered, you could use:

~~~text
```execute
kubectl get all -n $SESSION_NAMESPACE
```
~~~

and the value of the environment variable will be inserted by the shell.

(running-steps-on-container-start)=
Running steps on container start
--------------------------------

To run a script which makes use of the above environment variables when the container is started, in order to perform tasks such as pre-create YAML/JSON resource definitions with values filled out, you can add an executable shell script to the ``workshop/setup.d`` directory. The name of the executable shell script must have a ``.sh`` suffix for it to be recognised and run.

Be aware that if the container is restarted, the setup script will be run again in the new container. If the shell script is performing actions against the Kubernetes REST API using ``kubectl`` or through another means, then the actions it performs need to be tolerant of being run more than once.

When using a setup script to fill out values in resource files a useful utility to use is ``envsubst``. This could be used in a setup script as follows:

```shell
#!/bin/bash

envsubst < frontend/ingress.yaml.in > frontend/ingress.yaml
```

A reference of the form ``${INGRESS_DOMAIN}`` in the input file will be replaced with the value of the ``INGRESS_DOMAIN`` environment variable.

Setup scripts when run will have the workshop user home directory as the current working directory.

If you are creating or updating files in the file system and using a custom workshop image, ensure that the workshop image is created with correct file permissions to allow updates.

If a script needs to set environment variables which should then be available in any subsequent scripts which are executed, as well as by any processes or services run in the workshop container, such as the interactive shell, then the script can generate a list of the environment variables and write them to the file given by the ``WORKSHOP_ENV`` environment variable.

```shell
#!/bin/bash

echo "NAME=VALUE" >> $WORKSHOP_ENV
```

Details of environment variables should be written to the file in ``.env`` file format.

Running background applications
-------------------------------

The setup scripts are run once on container startup. Although you could use the script to start a background application which is needed to run in the container for the life of the workshop, if that application stops it will not be restarted.

If you need to run a background application, the preferred mechanism is to integrate the management of the background application with the supervisor daemon run within the container.

To have the supervisor daemon manage the application for you, add a configuration file snippet for the supervisor daemon in the ``workshop/supervisor`` directory. This configuration file must have a ``.conf`` extension.

The form of the configuration file snippet should be:

~~~text
[program:myapplication]
process_name=myapplication
command=/opt/myapplication/sbin/start-myapplication
stdout_logfile=/proc/1/fd/1
stdout_logfile_maxbytes=0
redirect_stderr=true
~~~

The application should send any logging output to ``stdout`` or ``stderr``, and the configuration snippet should in turn direct log output to ``/proc/1/fd/1`` so that it is captured in the container log file.

If you need to restart or shutdown the application within the workshop interactive terminal, you can use the ``supervisorctl`` control script.

(copying-and-pasting-in-terminals)=
Copying and pasting in terminals
--------------------------------

A workshop user can copy text from the terminals of the workshop dashboard, and paste text into them, with the keyboard shortcuts their platform's own terminals use. This holds for the terminals in the dashboard's tabs and for a terminal opened on a page of its own, but not for the terminal of the embedded editor, which has key bindings of its own.

On macOS, and on an iPad with a keyboard, ``Cmd+C`` copies the text selected in a terminal and ``Cmd+V`` pastes. ``Ctrl+C`` and ``Ctrl+V`` are sent to the shell, so that ``Ctrl+C`` interrupts the running command.

On Linux and other platforms, ``Ctrl+Shift+C`` copies the text selected in a terminal and leaves it selected, and does nothing when no text is selected. ``Ctrl+Shift+V`` pastes, while ``Ctrl+C`` and ``Ctrl+V`` are sent to the shell, so that ``Ctrl+C`` interrupts the running command.

Note that while a terminal has focus, ``Ctrl+Shift+C`` doesn't open the browser's element inspector, as it does elsewhere in the browser. The ``F12`` and ``Ctrl+Shift+I`` shortcuts still open the browser's developer tools.

On Windows, ``Ctrl+C`` copies the text selected in a terminal and then clears the selection, so that pressing ``Ctrl+C`` again interrupts the running command. When no text is selected, ``Ctrl+C`` is sent to the shell and interrupts the running command. ``Ctrl+V`` pastes, while ``Ctrl+Shift+C`` and ``Ctrl+Shift+V`` also copy and paste, as they do on Linux.

Note that because ``Ctrl+V`` pastes, it isn't sent to the shell on Windows, so a program in the terminal that reads ``Ctrl+V`` as a key of its own doesn't receive it. To start visual block mode in ``vim``, use ``Ctrl+Q`` instead of ``Ctrl+V``.

On every platform, the browser's right-click menu in a terminal also offers Copy and Paste.

To copy text from the workshop instructions into a terminal, select it and copy it with the browser's usual shortcut, which is ``Cmd+C`` on macOS and ``Ctrl+C`` elsewhere, then paste it into the terminal with the paste shortcut for your platform. Note that the workshop instructions are an ordinary web page, so the terminal shortcuts don't apply there. On Linux and Windows, ``Ctrl+Shift+C`` in the instructions opens the browser's element inspector, as on any web page.

The shortcuts work whether the workshop session is served over HTTPS or plain HTTP, including when the dashboard is shown inside the training portal, and the browser doesn't ask for permission to use the clipboard.

(choosing-light-or-dark-mode)=
Choosing light or dark mode
---------------------------

When the theme of the training portal offers a dark mode, as Educates' default theme does, the bar of the workshop dashboard has a menu between the refresh and full screen buttons, from which the workshop user chooses Light, Dark or System. Its button shows a sun, a moon or a half filled circle for the choice in force, and the menu shows a check by it. A theme offers the modes as [Light and dark modes](workshop-theme-color-modes) describes.

System, the choice until the workshop user makes another, follows the light or dark preference of the operating system, and switches when it does. The bar, the dialogs, the instructions and the terminals of the dashboard all follow the mode, as do the instructions and the terminal page opened in a window of their own from the dashboard's menu.

The choice is kept in a cookie on the ingress domain of the Educates install, so it holds in every workshop session of that install which the workshop user opens in the same browser. When the theme offers the modes on the pages of the training portal too, as Educates' default theme does, the bar of those pages has the same menu, and a choice made there holds in the workshop dashboard, and back. Note that when a training portal on another site embeds the dashboard, a browser which blocks the cookies of an embedded site keeps the choice only while the dashboard stays open.

Going in and out of full screen leaves the colours of the terminals as they are. To show a light terminal in full screen, such as on a projector, choose Light before going to full screen, with a theme which gives the terminals light colours in light mode, as Educates' default theme does.

Terminal user shell environment
-------------------------------

Environment variables set in the setup scripts run when the container starts, or background applications, do not directly affect the user environment of the terminal shell.

The shell environment makes use of ``bash`` and the ``$HOME/.bash_profile`` script is read to perform additional setup for the user environment. Because some default setup may be included in ``$HOME/.bash_profile``, you should not replace it as you will loose that configuration.

If you want to provide commands to initialize each shell environment, you can provide the file ``workshop/profile``. When this file exists, it would be sourced automatically when each shell environment is created.

The ``workshop/profile`` script should only be used for customizing the shell environment for the interactive terminals. That is, it should only be used for actions such as modifying the terminal prompt, setting up command line completion, or other actions which don't require more sophisticated steps to be taken, as these steps will be invoked separately for every terminal session. Any environment variables set in ``workshop/profile`` are not available when rendering workshop instructions.  

If you need to run more complicated actions, such as query the Kubernetes REST API, and set environment variables based on the results, you should instead use a ``workshop/setup.d`` script and write out details of any environment variables to the ``.env`` file, the name of which is given by the ``WORKSHOP_ENV`` environment variable, or create a file in the ``workshop/profile.d`` drectory. Any script files with a ``.sh`` extension found in this latter directory will be executed once inline with scripts used to initialize the overall container environment. This is done after the workshop content has been downloaded, with any ``profile.d`` scripts processed after the ``setup.d`` scripts have been run. As the ``profile.d`` scripts are executed inline to scripts used to initialize the container environment, any environment variables set and exported from the ``profile.d`` scripts will flow through and be available for use in the ``setup.d`` scripts, rendered workshop instructions, and the terminal sessions.

Note that the ``profile.d`` script feature is deprecated and will be removed in a future version. This applies equally to ``profile.d`` scripts supplied by extension packages. You should use the ``WORKSHOP_ENV`` mechanism for setting environment variables from a ``setup.d`` script instead.

Overriding terminal shell command
---------------------------------

Each terminal session will be started up using the ``bash`` terminal shell and a terminal prompt will be displayed, allowing commands to be manually entered or via clickable actions targetting the terminal session.

If you want to specify the command to be run for a terminal session, you can supply an executable shell script file in the ``workshop/terminal`` directory.

The name of the shell script file for a terminal session must be of the form ``<session>.sh``, where ``<session>`` is replaced with the name of the terminal session. The session names of the default terminals that can be configured to be displayed with the dashboard are "1", "2" and "3".

The shell script file might be used to run a terminal based application such as ``k9s``, or to create an ``ssh`` session to a remote system.

```shell
#!/bin/bash

exec k9s
```

If the command that is run exits, the terminal session will be marked as exited and you will need to reload that terminal session to start over again. Alternatively you could write the shell script file as a loop so it restarts the command you want to run if it ever exits.

```shell
#!/bin/bash

while true; do
    k9s
    sleep 1
done
```

If you still want to run an interactive shell, but want to output a banner at the start of the session with special information for the user, you can use a script file to output the banner and then run the interactive shell.

```shell
#!/bin/bash

echo
echo "Your session namespace is "$SESSION_NAMESPACE".
echo

exec bash
```

In the case where you need to provide a default command for all terminal sessions regardless of name, such as to redirect all sessions to a virtual machine or container, you can do so by providing an executable shell script ``terminal.sh`` in the ``workshop`` directory. Note that a terminal script for a specific named terminal session, if it also exists, will take precedence over this default terminal script.
