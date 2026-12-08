import base64

def xget(obj, key, default=None):
    """Looks up a property within an object using a dotted path as key.
    If the property isn't found, then return the default value.

    """

    keys = key.split(".")
    value = default

    for key in keys:
        value = obj.get(key)
        if value is None:
            return default

        obj = value

    return value


def api_error_message(exc):
    """The reason a request to create an object failed, for a status
    message. For a request the API server refused, it is the message of the
    Status the API server returned, such as an admission webhook's denial,
    which pykube gives as the error's text."""

    message = str(exc).strip()

    return message or type(exc).__name__


def image_pull_policy(image):
    if (
        image.endswith(":main")
        or image.endswith(":master")
        or image.endswith(":develop")
        or image.endswith(":latest")
        or ":" not in image
    ):
        return "Always"
    else:
        return "IfNotPresent"


def add_image_pull_secrets(body, names):
    """Names each of the image pull Secrets on a ServiceAccount body,
    keeping the ones it already names, and reports whether the body
    changed. Bodies of any other kind are left alone.

    A pod takes its ServiceAccount's image pull secrets only when it is
    created, so naming them before the ServiceAccount is created or used
    means no pod runs without them, even when the Secrets themselves are
    copied into the namespace a moment later.

    """

    if body.get("apiVersion") != "v1" or body.get("kind") != "ServiceAccount":
        return False

    changed = False

    for name in names:
        secrets = body.setdefault("imagePullSecrets", [])
        if {"name": name} not in secrets:
            secrets.append({"name": name})
            changed = True

    return changed


# The label session applications carry, and the value it has on the
# namespace of a session's vcluster. The session manager's chart copies the
# image pull Secrets into namespaces carrying it even when workshop session
# namespaces get none, since the session user cannot reach that namespace.

APPLICATION_LABEL = "training.educates.dev/application"
VCLUSTER_APPLICATION = "vcluster"


def _is_namespace(body):
    return body.get("apiVersion") == "v1" and body.get("kind", "").lower() == "namespace"


def vcluster_namespace_names(objects):
    """Returns the names of the vcluster namespaces among the objects a
    session application creates.

    """

    return {
        xget(body, "metadata.name")
        for body in objects
        if _is_namespace(body)
        and xget(body, "metadata.labels", {}).get(APPLICATION_LABEL)
        == VCLUSTER_APPLICATION
    }


def without_vcluster_application_label(body):
    """Removes the vcluster application label from a namespace a workshop
    provides, so that it cannot get the image pull Secrets that only the
    namespace of a session's vcluster gets, and returns the body.

    """

    if _is_namespace(body):
        labels = xget(body, "metadata.labels", {})
        if labels.get(APPLICATION_LABEL) == VCLUSTER_APPLICATION:
            del labels[APPLICATION_LABEL]

    return body


def gets_image_pull_secrets(body, vcluster_namespaces, session_namespaces):
    """Reports whether an object created for a workshop session is, or is in,
    a namespace the image pull Secrets are copied into: any session namespace
    while session_namespaces is true, and otherwise only one of the
    vcluster_namespaces.

    """

    if session_namespaces:
        return True

    if _is_namespace(body):
        return xget(body, "metadata.name") in vcluster_namespaces

    return xget(body, "metadata.namespace") in vcluster_namespaces


def resource_owned_by(child, parent):
    api_version = xget(parent, "apiVersion")
    kind = xget(parent, "kind")
    name = xget(parent, "metadata.name")
    uid = xget(parent, "metadata.uid")

    for reference in xget(child, "metadata.ownerReferences", []):
        if (
            xget(reference, "apiVersion") == api_version
            and xget(reference, "kind") == kind
            and xget(reference, "name") == name
            and xget(reference, "uid") == uid
        ):
            return True

    return False


def substitute_variables(obj, variables, encode=True, recurse=6):
    if isinstance(obj, str):
        original_obj = obj
        for _ in range(recurse):
            if "$(" not in obj:
                break
            for k, v in variables.items():
                obj = obj.replace(f"$({k})", v)
            if obj == original_obj:
                break
        if encode and obj.startswith("$(base64(") and obj.endswith("))"):
            obj = base64.b64encode(obj[9:-2].encode("utf-8")).decode("ascii").strip()
        return obj
    elif isinstance(obj, dict):
        return {k: substitute_variables(v, variables, encode, recurse) for k, v in obj.items()}
    elif isinstance(obj, list):
        return [substitute_variables(v, variables, encode, recurse) for v in obj]
    elif callable(obj):
        return obj(variables)
    else:
        return obj


def smart_overlay_merge(target, patch, attr="name"):
    if isinstance(patch, dict):
        for key, value in patch.items():
            if key not in target:
                target[key] = value
            elif type(target[key]) != type(value):
                target[key] = value
            elif isinstance(value, (dict, list)):
                smart_overlay_merge(target[key], value, attr)
            else:
                target[key] = value
    elif isinstance(patch, list):
        appended_items = []
        for patch_item in patch:
            if isinstance(patch_item, dict) and attr in patch_item:
                for i, target_item in enumerate(target):
                    if (
                        isinstance(target_item, dict)
                        and target_item.get(attr) == patch_item[attr]
                        and patch_item[attr] not in appended_items
                    ):
                        smart_overlay_merge(target[i], patch_item, attr)
                        break
                else:
                    if patch_item[attr] not in appended_items:
                        appended_items.append(patch_item[attr])
                    target.append(patch_item)
            else:
                target.append(patch_item)


class Applications:
    defaults = {
        "console": False,
        "docker": False,
        "editor": False,
        "files": False,
        "git": False,
        "examiner": False,
        "registry": False,
        "slides": False,
        "terminal": True,
        "uploads": False,
        "vcluster": False,
        "workshop": True,
        "webdav": False,
    }

    def __init__(self, configuration):
        self.configuration = configuration

    def names(self):
        return self.defaults.keys()

    def __iter__(self):
        return iter(self.defaults)

    def is_enabled(self, name):
        return self.configuration.get(name, {}).get(
            "enabled", self.defaults.get(name, False)
        )

    def properties(self, name):
        return self.configuration.setdefault(name, {})

    def property(self, name, key, default=None):
        properties = self.properties(name)
        keys = key.split(".")
        value = default
        for key in keys:
            value = properties.get(key)
            if value is None:
                return default
            properties = value
        return value
