# Instrucciones globales para sesiones en la nube

> **Para qué sirve este archivo.** En tu Mac existe `~/.claude/CLAUDE.md` con las reglas
> generales de todos los proyectos. Ese archivo **no viaja a la nube** (vive en tu máquina,
> no en el repo). Este documento guarda la copia y la forma de instalarlo en cada VM.
>
> Aplica sobre todo a sesiones con **varios repos**: ahí los `CLAUDE.md` de cada repo no se
> cargan (la sesión arranca por encima de los clones), pero el archivo de usuario sí.

## El contenido

```markdown
## Reglas generales (todos los proyectos)

- No inventes: si no lo sabes, dilo y verifícalo en el código, el log o la base.
- La documentación larga vive en `docs/`, no en `CLAUDE.md`. Ese archivo es para reglas.
- Antes de tocar un módulo, lee su `docs/lecciones/` si existe.
- No escribas tests automáticos salvo que el dueño lo pida; anótalos donde el repo indique.
- No reinicies servidores ni hagas `git push` / `git switch` / `git pull` sin permiso explícito.
- Si el repo tiene su propio `CLAUDE.md`, ese manda sobre este.
```

## Cómo instalarlo en una sesión de la nube

En [claude.ai/code](https://claude.ai/code), en el selector de environment (el control bajo el
cuadro de mensaje) → **Setup script**. Pega esto:

```bash
#!/bin/bash
mkdir -p ~/.claude
cat > ~/.claude/CLAUDE.md <<'EOF'
## Reglas generales (todos los proyectos)

- No inventes: si no lo sabes, dilo y verifícalo en el código, el log o la base.
- La documentación larga vive en `docs/`, no en `CLAUDE.md`. Ese archivo es para reglas.
- Antes de tocar un módulo, lee su `docs/lecciones/` si existe.
- No escribas tests automáticos salvo que el dueño lo pida; anótalos donde el repo indique.
- No reinicies servidores ni hagas git push / git switch / git pull sin permiso explícito.
- Si el repo tiene su propio CLAUDE.md, ese manda sobre este.
EOF
```

El script corre como `root` en Ubuntu 24.04 antes de que Claude Code arranque, y la sesión
lo carga como instrucciones de usuario.

## Límites que conviene recordar

- **No viaja solo.** Si creas otro environment, o usas otra cuenta, hay que repetir el setup script.
- **Duración:** debe terminar en menos de ~5 minutos y salir con código 0, o el environment no se cachea.
- **Solo sesiones en la nube.** Las sesiones locales ya leen `~/.claude/CLAUDE.md` de la Mac.
- **Un repo por sesión** es lo recomendable cuando el trabajo depende de las reglas del proyecto:
  con varios repos la sesión arranca sobre los clones y solo lee `enabledPlugins` y
  `extraKnownMarketplaces` de cada `.claude/settings.json`.
