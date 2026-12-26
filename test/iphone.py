# A bare WebKit window without a toolbar, so it can be as narrow as an iPhone. test/iphone.js drives it through WebKitWebDriver.
import gi
gi.require_version("Gtk", "3.0")
gi.require_version("WebKit2", "4.1")
from gi.repository import Gtk, WebKit2

context = WebKit2.WebContext.get_default()
context.set_automation_allowed(True)
window = Gtk.Window()
window.set_decorated(False)
window.set_default_size(414, 896)
view = WebKit2.WebView(is_controlled_by_automation=True, web_context=context)
window.add(view)
window.connect("destroy", Gtk.main_quit)


def started(_, session):
    info = WebKit2.ApplicationInfo()
    info.set_name("iphone")
    info.set_version(WebKit2.get_major_version(), WebKit2.get_minor_version(), WebKit2.get_micro_version())
    session.set_application_info(info)
    session.connect("create-web-view", lambda *_: view)


context.connect("automation-started", started)
window.show_all()
Gtk.main()
