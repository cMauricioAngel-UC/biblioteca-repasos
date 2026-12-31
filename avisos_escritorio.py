"""Muestra el panel de avisos de la Biblioteca de Repasos en Wayland."""

import argparse
from ctypes import CDLL
import sys

# GTK4 necesita enlazar Layer Shell antes de cargar el cliente Wayland.
CDLL("libgtk4-layer-shell.so.0")

import gi

gi.require_version("Gtk", "4.0")
gi.require_version("Gdk", "4.0")
gi.require_version("Gtk4LayerShell", "1.0")
from gi.repository import Gdk, Gio, Gtk, Gtk4LayerShell as LayerShell


MARGEN = 12
LADO_BOTON = 44
SEPARACION_PANEL = 8

ESTILOS = """
window.avisos-superficie {
    background: transparent;
    box-shadow: none;
}

.avisos-boton, .avisos-panel {
    background: #1c2425;
    border: 1px solid #719185;
    border-radius: 10px;
}

.avisos-boton, .avisos-cerrar {
    background-image: none;
    box-shadow: none;
    color: #a9e2c2;
    padding: 0;
}

.avisos-boton:checked {
    background-color: #30483d;
    border-color: #a9e2c2;
}

.avisos-cerrar {
    background: transparent;
    border: 1px solid transparent;
    border-radius: 6px;
}

.avisos-boton:hover, .avisos-cerrar:hover {
    background-color: #30483d;
}

.avisos-boton:focus-visible, .avisos-cerrar:focus-visible {
    outline: 2px solid #a9e2c2;
    outline-offset: -3px;
}

.avisos-cabecera {
    padding: 6px 8px 6px 14px;
    border-bottom: 1px solid #465954;
}

.avisos-titulo {
    color: #e2f0e9;
    font-family: "JetBrains Mono", monospace;
    font-size: 14px;
    font-weight: bold;
}

.avisos-estado {
    color: #bed0c7;
    font-family: "JetBrains Mono", monospace;
    font-size: 13px;
    padding: 16px 14px 20px;
}
"""


class Avisos(Gtk.Application):
    def __init__(self, conector):
        super().__init__(application_id="local.bibliotecarepasos.Avisos")
        self.conector = conector
        self.monitor = None
        self.ventana_boton = None
        self.panel = None

    def do_startup(self):
        Gtk.Application.do_startup(self)
        self.hold()

        pantalla = Gdk.Display.get_default()
        estilos = Gtk.CssProvider()
        estilos.load_from_string(ESTILOS)
        Gtk.StyleContext.add_provider_for_display(
            pantalla, estilos, Gtk.STYLE_PROVIDER_PRIORITY_APPLICATION
        )

        self.monitores = pantalla.get_monitors()
        self.monitores.connect("items-changed", self.actualizar_monitor)

    def do_activate(self):
        self.actualizar_monitor()

    def actualizar_monitor(self, *_):
        monitor = next(
            (item for item in self.monitores if item.get_connector() == self.conector),
            None,
        )
        if monitor == self.monitor:
            return
        if self.ventana_boton is not None:
            self.ventana_boton.destroy()
            self.panel.destroy()
            self.ventana_boton = self.panel = None
        self.monitor = monitor
        if monitor is not None:
            self.crear_ventanas()

    def superficie(self, nombre, margen_superior):
        ventana = Gtk.Window(application=self, title="Avisos de repaso")
        ventana.set_decorated(False)
        ventana.set_resizable(False)
        ventana.add_css_class("avisos-superficie")

        LayerShell.init_for_window(ventana)
        LayerShell.set_namespace(ventana, nombre)
        LayerShell.set_layer(ventana, LayerShell.Layer.BOTTOM)
        LayerShell.set_monitor(ventana, self.monitor)
        # El margen se mide desde la pantalla y el widget no reserva espacio.
        LayerShell.set_exclusive_zone(ventana, -1)
        LayerShell.set_keyboard_mode(ventana, LayerShell.KeyboardMode.ON_DEMAND)
        for borde, margen in (
            (LayerShell.Edge.TOP, margen_superior),
            (LayerShell.Edge.RIGHT, MARGEN),
        ):
            LayerShell.set_anchor(ventana, borde, True)
            LayerShell.set_margin(ventana, borde, margen)
        return ventana

    def crear_ventanas(self):
        self.panel = self.superficie(
            "repasos-avisos-panel", MARGEN + LADO_BOTON + SEPARACION_PANEL
        )
        self.panel.set_default_size(286, -1)

        cuerpo = Gtk.Box(orientation=Gtk.Orientation.VERTICAL)
        cuerpo.add_css_class("avisos-panel")
        cabecera = Gtk.Box(spacing=8)
        cabecera.add_css_class("avisos-cabecera")
        titulo = Gtk.Label(label="Avisos de repaso", xalign=0, hexpand=True)
        titulo.add_css_class("avisos-titulo")

        cerrar = Gtk.Button(icon_name="window-close-symbolic")
        cerrar.set_size_request(36, 36)
        cerrar.set_tooltip_text("Cerrar avisos de repaso")
        cerrar.update_property(
            [Gtk.AccessibleProperty.LABEL], ["Cerrar avisos de repaso"]
        )
        cerrar.add_css_class("avisos-cerrar")
        cerrar.connect("clicked", self.cerrar_panel)
        cabecera.append(titulo)
        cabecera.append(cerrar)
        cuerpo.append(cabecera)

        estado = Gtk.Label(label="Todavía no hay avisos", xalign=0, wrap=True)
        estado.add_css_class("avisos-estado")
        cuerpo.append(estado)
        self.panel.set_child(cuerpo)
        self.panel.connect("close-request", self.cerrar_panel)
        teclas = Gtk.EventControllerKey()
        teclas.connect("key-pressed", self.pulsar_tecla)
        self.panel.add_controller(teclas)

        self.ventana_boton = self.superficie("repasos-avisos-boton", MARGEN)
        icono = Gio.ThemedIcon.new_from_names(
            ["notification-symbolic", "preferences-system-notifications-symbolic"]
        )
        campana = Gtk.Image.new_from_gicon(icono)
        campana.set_pixel_size(18)
        self.boton = Gtk.ToggleButton(child=campana)
        self.boton.set_size_request(LADO_BOTON, LADO_BOTON)
        self.boton.set_tooltip_text("Abrir avisos de repaso")
        self.boton.update_property([Gtk.AccessibleProperty.LABEL], ["Avisos de repaso"])
        self.boton.update_state([Gtk.AccessibleState.EXPANDED], [0])
        self.boton.add_css_class("avisos-boton")
        self.boton.connect("toggled", self.mostrar_panel)
        self.ventana_boton.set_child(self.boton)
        self.ventana_boton.set_visible(True)

    def mostrar_panel(self, boton):
        abierto = boton.get_active()
        self.panel.set_visible(abierto)
        boton.update_state([Gtk.AccessibleState.EXPANDED], [int(abierto)])
        boton.set_tooltip_text(
            "Cerrar avisos de repaso" if abierto else "Abrir avisos de repaso"
        )

    def cerrar_panel(self, *_):
        self.boton.set_active(False)
        return True

    def pulsar_tecla(self, _controlador, tecla, _codigo, _modificadores):
        if tecla == Gdk.KEY_Escape:
            return self.cerrar_panel()
        return False


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--monitor", default="eDP-1", help="Conector de la pantalla principal")
    opciones = parser.parse_args()
    if not Gtk.init_check() or not LayerShell.is_supported():
        sys.exit("Los avisos necesitan una sesión de Wayland con Layer Shell.")
    return Avisos(opciones.monitor).run([])


if __name__ == "__main__":
    sys.exit(main())
