"""Optional Firefox integration test; requires Selenium and geckodriver."""
import json, os, sys, tempfile, threading, time, zipfile
from pathlib import Path
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from selenium import webdriver
from selenium.webdriver.firefox.options import Options
from selenium.webdriver.firefox.service import Service
from selenium.webdriver.support.ui import WebDriverWait
ROOT=Path(__file__).resolve().parents[1]
class Fixture(BaseHTTPRequestHandler):
    def log_message(self,*args):pass
    def do_GET(self):
        data=b'<html><title>Fixture</title><ins class="adsbygoogle">ad</ins><div id="ad-banner-1">banner</div><div id="extra-ad">extra</div><article>content</article></html>'
        self.send_response(200);self.send_header('Content-Type','text/html');self.end_headers();self.wfile.write(data)
with tempfile.TemporaryDirectory() as temp:
    archive=Path(temp)/'test.xpi'
    with zipfile.ZipFile(archive,'w',zipfile.ZIP_DEFLATED) as z:
        for p in (ROOT/'extension-firefox').rglob('*'):
            if p.is_file():z.write(p,p.relative_to(ROOT/'extension-firefox'))
    fixture=ThreadingHTTPServer(('127.0.0.1',0),Fixture);threading.Thread(target=fixture.serve_forever,daemon=True).start()
    options=Options()
    if os.environ.get('FIREFOX_BINARY'):options.binary_location=os.environ['FIREFOX_BINARY']
    options.add_argument('-headless');options.set_preference('extensions.dnr.feedback',True);options.set_preference('browser.shell.checkDefaultBrowser',False)
    driver=webdriver.Firefox(options=options,service=Service(service_args=['--allow-system-access']))
    try:
        print('Firefox',driver.capabilities['browserVersion'],flush=True)
        addon=driver.install_addon(str(archive),temporary=True);assert addon=='xoxo-oliva@aend-tech.com'
        driver.set_context('chrome');uuid=driver.execute_script('return JSON.parse(Services.prefs.getStringPref("extensions.webextensions.uuids"))["xoxo-oliva@aend-tech.com"]')
        driver.execute_script('gBrowser.selectedTab=gBrowser.addTab(arguments[0],{triggeringPrincipal:Services.scriptSecurityManager.getSystemPrincipal()});','moz-extension://'+uuid+'/ui/options.html')
        driver.set_context('content');driver.switch_to.window(driver.window_handles[-1]);time.sleep(2)
        def call(message):return driver.execute_async_script('const m=arguments[0], done=arguments[1]; browser.runtime.sendMessage(m).then(done,e=>done({error:String(e)}));',message)
        state=call({'type':'state'});assert state.get('ok'),state;assert state['youtubeRegistered'],state;print('DNR & MAIN registration PASS',flush=True)
        result=call({'type':'filterImportFile','filename':'test.txt','mode':'block','text':'||extra.example^\n###extra-ad'});assert result.get('ok'),result;print('IMPORT PASS',flush=True)
        driver.execute_script('const el=document.querySelector("#locale");el.value="es";el.dispatchEvent(new Event("change"));');WebDriverWait(driver,8).until(lambda d:d.execute_script('return document.querySelector("#save").textContent')=='Guardar ajustes');print('SPANISH UI PASS',flush=True)
        driver.get(f'http://127.0.0.1:{fixture.server_port}/');WebDriverWait(driver,10).until(lambda d:d.execute_script('return ["ins","#extra-ad","#ad-banner-1"].every(sel=>getComputedStyle(document.querySelector(sel)).display==="none")') is True);result=driver.execute_script('return [getComputedStyle(document.querySelector("ins")).display,getComputedStyle(document.querySelector("#ad-banner-1")).display,getComputedStyle(document.querySelector("#extra-ad")).display,getComputedStyle(document.querySelector("article")).display]');assert result==['none','none','none','block'],result;print('CSS PASS',result,flush=True)
        print('PASS',flush=True)
    finally:driver.quit();fixture.shutdown();fixture.server_close()
