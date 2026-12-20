Themes style the dashboard, instructions and training portal through Educates' design tokens
============================================================================================

The workshop dashboard, the workshop instructions and the pages of the
training portal take their colours, fonts and corner radii from CSS custom
properties which Educates defines, and a theme styles them by setting those
properties in its ``workshop-dashboard.css``, ``workshop-instructions.css``
and ``training-portal.css``. The tokens come in two layers. Role tokens name
what a colour is for, after the names Educates Sites gives its own tokens,
under an ``--educates-`` prefix: ``--educates-color-background``,
``--educates-color-surface``, ``--educates-color-ink``,
``--educates-color-ink-muted``, ``--educates-color-line``,
``--educates-color-accent``, ``--educates-color-accent-strong``,
``--educates-color-on-accent``, ``--educates-color-accent-soft``,
``--educates-color-header`` and ``--educates-color-on-header``, with
``--educates-font-sans``, ``--educates-font-heading``,
``--educates-radius-card`` and ``--educates-radius-control``. Educates maps
them onto Bootstrap's own variables. Component tokens cover what no role
fits: the header, body and state colours of a clickable action, the
admonitions, code blocks and the terminal, whose ``--educates-terminal-*``
tokens give its background, foreground, cursor, cursor accent, selection
background, its sixteen colours by name from ``--educates-terminal-black`` to
``--educates-terminal-bright-white``, and its font size. Each component token
defaults to a role token, to a mix of role tokens, or to a fixed colour where
no role fits, such as the green, orange and red of a clickable action's
states and the colours of the warning and danger admonitions. The terminal
tokens have no light default, so that a terminal keeps the light text on
black of xterm.js, the terminal emulator, until a theme sets them. Educates'
own stylesheets read their colours from the tokens, or from Bootstrap's
variables which the role tokens set, in place of fixed colours, but for
shadows, which stay a faint black in either mode. Educates declares a light
value for every role token, the light colour Bootstrap gives the variable the
role sets, and a default for every component token but the terminal's, so
that a theme's own rules can read them. The accent and the strong accent take
their values from Bootstrap's ``--bs-primary-rgb`` and
``--bs-link-color-rgb`` triplets, so that a theme which sets only a triplet
still colours what follows the role.

The training portal's pages read the role tokens alone. They are the
catalogue and its alerts, login, registration, the finished page and the
cover the session page shows while a session starts. A theme sets the tokens
for them in its ``training-portal.css``, which every portal page loads after
Educates' portal stylesheet. That stylesheet declares the role tokens with
the dashboard's light and dark values and maps them onto Bootstrap's
variables as the dashboard does, so that one palette styles the portal and
its workshops. The portal uses Bootstrap 5.3.8, the dashboard's version,
whose components read those variables. Its bar at the top of the pages and
its cover take the header role, as the bar of the instructions and the
dashboard's cover do. The portal reads no component token. Its alerts keep
Bootstrap's colours, and the lights of the catalogue their own, since no role
fits them. The Django admin pages keep their own styles.

A theme declares the colour modes it supports with ``--educates-color-modes``
on ``:root`` in both its ``workshop-dashboard.css`` and its
``workshop-instructions.css``, since the instructions and the terminal page,
opened in windows of their own, each load only one of them. A value of
``light dark`` lets the workshop user choose light, dark or the system's mode
from the dashboard, ``dark`` is always dark, and no declaration, or
``light``, is light only, as every theme was before. A theme gives its dark
values under ``[data-bs-theme="dark"]``, the attribute Bootstrap 5.3's colour
modes read, which the dashboard sets on itself and on the instructions, and
which the instructions and the terminal page in windows of their own set on
themselves. Educates gives dark values of its own to the role tokens, to the
component tokens with a fixed colour, and to the terminal tokens, a dark navy
palette matching its dark pages, so that a theme which opts in has a whole
dark page, and a dark terminal unless it sets its own. A token which a theme
sets on ``:root`` alone keeps its value in dark mode, since the theme's
stylesheets load after Educates' and their ``:root`` rule is as specific as
Educates' dark one, so a theme which opts in gives a dark value under
``[data-bs-theme="dark"]`` for each token it sets, the terminal's included.
The default theme which the session-manager chart renders declares ``light
dark``, and sets the terminal tokens in both modes.

A theme declares the portal's modes in its ``training-portal.css`` the same
way. The portal's navbar then shows the dashboard's menu, and each portal page
sets its mode before its first paint from the same cookie on the ingress
domain, so that a choice made in the portal holds in the dashboard and back.
The portal builds its image from ``training-portal/`` alone, with no
JavaScript build, so the gateway's build bundles the colour mode code for it
from the dashboard's own sources, and the portal commits the bundle beside its
vendored Bootstrap, which ``make test-workshop-gateway`` checks against a
fresh build. The default theme declares ``light dark`` for the portal too.

Until now a theme could style the dashboard and instructions only by
overriding Educates' own selectors, a contract nobody documented, which
changed between releases and needed ``!important`` against Bootstrap's
utility classes, and it could not reach the terminal at all. Fixed colours
could not follow a dark mode either. Tokens give theme authors a contract
which names what each value is for, which the generator of Educates Sites can
write from a brand, and which survives changes to the markup.

Once themes set the tokens, renaming or removing one breaks every theme which
sets it. The names are an interface kept stable, and a token which has to go
is deprecated first.

Considered options
------------------

The names Educates Sites uses, without a prefix, such as
``--color-background``, were what Educates Sites asked for. A theme, or the
CSS a workshop adds to its own instructions, which defined a ``--color-*``
property for its own use would then change Educates' colours without meaning
to. The prefix keeps Educates' tokens apart, and the generator of Educates
Sites maps its names onto them.

Dark rules beside the light ones, under ``[data-bs-theme="dark"]`` and
Educates' own selectors, would have been quicker to add. Themes would then
have to match Educates' selectors once for each mode, which is the
undocumented contract the tokens replace.

Only component tokens, one for each element, would have left a brand to fill
in a value for every element. The role layer lets a theme set a dozen values
and have every element follow.

Every portal offering dark mode, with a theme opting out, would have shown
existing themes, written for light pages, mixing their light colours with
Educates' dark ones until their authors updated them. Opting in leaves them as
they were.

Leaving the terminal tokens unset in dark mode as well would have kept light
text on black, in both modes, for a theme which sets none. Educates' dark
navy terminal matches the dark pages around it instead. A theme which sets a
light terminal background on ``:root`` alone then shows it in dark mode with
the colours of Educates' dark palette, which the theme's own dark values
avoid.

Keeping the portal's bar dark grey, through a component token of its own,
would have kept its look as it was. The bar is the header of the portal's
site, which the header role names, as Educates Sites' header token does for a
site, so a theme which sets the header colours the portal's bar with the bar
of the instructions.

A ``TrainingPortal`` setting turning dark mode on would have needed a new
field, passed by the session manager to every workshop session, and would
have kept the declaration apart from the theme which has to provide the dark
values.

Consequences
------------

A portal without a theme looks much as before in light mode. One value for
each role cannot give every element of the instructions the colour it had, so
those elements take their role's value, or a mix of roles. The text and code
of the instructions are darker, the headers of clickable actions and the notes
take Bootstrap's blues, and their page has rounded corners. The default theme
also gives the terminal dark text on white in light mode, and dark navy pages
and terminal in dark mode, in place of the light text on black the terminal
always had.

Full screen no longer changes the terminal's colours. The light terminal
which a shift-click on the full screen button gave is gone, and a workshop
user who wants a light terminal chooses light mode instead. Colours which a
program in the terminal sets survive leaving full screen, which they did not
before.

Themes which style Educates' selectors keep working, since the classes stay,
and they stay light only until they declare their modes. A theme which
declares dark mode, and sets no terminal tokens, has terminals of light text
on black in light mode and Educates' dark navy terminals in dark mode. A
theme's script which sets the terminal's colours through the dashboard's
undocumented ``terminals.set_theme_all_terminals()`` keeps working, until the
workshop user changes mode and the tokens apply again.

The workshop user's choice of mode is kept in a cookie on the ingress domain,
so it follows them across the workshop sessions of one install and the pages
of its training portals in one browser, whichever of them it was made in. A
training portal whose host name is outside the ingress domain keeps its own
choice. The editor, the console, slides, custom dashboard tabs and the
training portal's Django admin pages do not follow it.

Without a theme, the training portal's pages keep the colours of their
backgrounds and text. Their bar takes the header's blue in place of
Bootstrap's dark grey, the catalogue's cards take the line colour for their
border and the card radius, and their alerts, fields and buttons take
Bootstrap 5.3's colours and corners.
A theme which styled the portal's bar or title through Bootstrap's ``bg-dark``
or ``text-white`` classes with ``!important`` keeps its colours, since
Educates' rules on them are no more specific than those classes.

The user docs describe the tokens and ``--educates-color-modes`` as the theme
contract.
