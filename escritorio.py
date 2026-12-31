"""Integra la biblioteca en el menú de la sesión Linux de este usuario."""
import argparse
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import time
from urllib.error import URLError
from urllib.request import ProxyHandler, build_opener

PROJECT = Path(__file__).resolve().parent
UNIT = "biblioteca-repasos.service"
AVISOS_UNIT = "biblioteca-repasos-avisos.service"
URL = "http://127.0.0.1:8765/"
local = build_opener(ProxyHandler({}))


def running():
    try:
        with local.open(URL + "api/estado", timeout=0.5) as response:
            state = json.load(response)
    except (URLError, TimeoutError, ValueError, OSError):
        return False
    return isinstance(state, dict) and state == {
        "app": "biblioteca-repasos", "project": str(PROJECT),
        "database": str(PROJECT / "data/progreso.sqlite3"),
    }


def systemctl(*args, check=True):
    return subprocess.run(["systemctl", "--user", *args], capture_output=True, text=True, check=check)


def quoted(path):
    return '"' + str(path).replace('\\', '\\\\').replace('"', '\\"').replace('%', '%%') + '"'


def install_avisos(monitor):
    config = Path(os.environ.get("XDG_CONFIG_HOME") or Path.home() / ".config")
    units = config / "systemd/user"
    units.mkdir(parents=True, exist_ok=True)
    unit = units / AVISOS_UNIT
    unit.write_text(f"""[Unit]
Description=Avisos de la Biblioteca de Repasos
PartOf=graphical-session.target
Requisite=graphical-session.target
After=graphical-session.target

[Service]
Type=exec
Environment=GDK_BACKEND=wayland
ExecStart=/usr/bin/python3 {quoted(PROJECT / 'avisos_escritorio.py')} --monitor {quoted(monitor)}
Restart=on-failure
RestartSec=2

[Install]
WantedBy=graphical-session.target
""", encoding="utf-8")
    systemctl("daemon-reload")
    systemctl("enable", AVISOS_UNIT)
    systemctl("restart", AVISOS_UNIT)
    print(unit)


def install():
    config = Path(os.environ.get("XDG_CONFIG_HOME") or Path.home() / ".config")
    data = Path(os.environ.get("XDG_DATA_HOME") or Path.home() / ".local/share")
    units, apps = config / "systemd/user", data / "applications"
    units.mkdir(parents=True, exist_ok=True)
    apps.mkdir(parents=True, exist_ok=True)

    unit = units / UNIT
    unit.write_text(f"""[Unit]
Description=Biblioteca de Repasos

[Service]
Type=exec
ExecStart=/usr/bin/python3 {quoted(PROJECT / 'servidor.py')}
""", encoding="utf-8")
    systemctl("daemon-reload")
    desktop = apps / "biblioteca-repasos.desktop"
    command = "/usr/bin/python3 " + quoted(PROJECT / "escritorio.py")
    desktop.write_text(f"""[Desktop Entry]
Type=Application
Name=Biblioteca de Repasos
Comment=Practicar y retomar ejercicios en el navegador
Exec={command} abrir
Icon={PROJECT / 'web/marca.svg'}
Terminal=false
Categories=Education;
Keywords=Estudio;Ejercicios;Repaso;
Actions=Cerrar;

[Desktop Action Cerrar]
Name=Cerrar biblioteca
Exec={command} cerrar
""", encoding="utf-8")
    # Rofi muestra aplicaciones y normalmente omite sus acciones secundarias.
    (apps / "biblioteca-repasos-cerrar.desktop").write_text(f"""[Desktop Entry]
Type=Application
Name=Cerrar Biblioteca de Repasos
Comment=Detener la biblioteca local después de guardar
Exec={command} cerrar
Icon={PROJECT / 'web/marca.svg'}
Terminal=false
Categories=Education;
""", encoding="utf-8")
    if shutil.which("update-desktop-database"):
        subprocess.run(["update-desktop-database", str(apps)], check=True)
    print(desktop)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("accion", choices=("abrir", "cerrar", "instalar", "instalar-avisos"))
    parser.add_argument("--monitor", default="eDP-1", help="Conector de la pantalla para los avisos")
    options = parser.parse_args()
    action = options.accion
    if action == "instalar":
        install()
    elif action == "instalar-avisos":
        install_avisos(options.monitor)
    elif action == "cerrar":
        systemctl("stop", UNIT)
        if running():
            raise RuntimeError("La biblioteca está abierta desde otra sesión. Ciérrala donde la iniciaste.")
    else:
        if not running():
            systemctl("start", UNIT)
            for _ in range(60):
                if running():
                    break
                if systemctl("is-failed", "--quiet", UNIT, check=False).returncode == 0:
                    break
                time.sleep(0.1)
            if not running():
                raise RuntimeError("No se pudo abrir la biblioteca en el puerto 8765. Revisa si otra aplicación lo está usando.")
        # También funciona si el servicio ya estaba abierto al actualizar la interfaz.
        subprocess.run(["xdg-open", URL + "web/opcion-c/index.html"], check=True)


if __name__ == "__main__":
    try:
        main()
    except (OSError, RuntimeError, subprocess.SubprocessError) as exc:
        message = str(exc)
        if shutil.which("notify-send"):
            subprocess.run(["notify-send", "Biblioteca de Repasos", message], check=False)
        sys.exit(message)
