"""Testa a extensão num Chromium real contra um portal SIMULADO (nada vai à internet).
pip install playwright && playwright install chromium && python test/test_extension.py"""
import email.utils, json, pathlib, subprocess, tempfile, time
from playwright.sync_api import expect, sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
B = "https://prenotami.esteri.it"
HEAD = """<!doctype html><html lang=it><meta charset=utf-8><body><form id=logoutForm action=/Home/LogOut><button>Esci</button></form><main>
<script>window.ev=[];for(const t of['click','submit'])addEventListener(t,e=>ev.push([t,e.isTrusted]),true)</script>"""
SERVICES = HEAD + """<table id=dataTableServices><tbody>
<tr><td>Passaporti</td><td>Rinnovo passaporto</td><td>x</td><td><a href=/Services/Booking/11><button>Prenota</button></a></td></tr>
<tr><td>Passaporti</td><td>Primo passaporto</td><td>x</td><td><a href=/Services/Booking/22><button>Prenota</button></a></td></tr></tbody></table>"""
OTP = "<div><label>Codice OTP</label><input id=otp-input name=OtpInput><button type=button id=otp-send>Invia nuovo codice</button></div>"
def form(otp): return HEAD + f"""<form id=bookingForm action=/Services/Booking/22?tok=SEGREDO method=post>
<input type=hidden name=__RequestVerificationToken value=SEGREDO_TOKEN>
<p>Cliente mario@example.com</p>
<div><label>Tipo Prenotazione</label><select id=typeofbookingddl><option>Prenotazione Singola<option>Prenotazione Multipla</select></div>
<div><label>Possiede un passaporto italiano scaduto? *</label><select id=ddls_0><option value=''><option>Sì<option>No</select></div>
<div><label>Ha figli minorenni? *</label><select id=ddls_1><option value=''><option>Si<option>No</select></div>
<div><label>Numero di figli minorenni</label><input id=DatiAddizionaliPrenotante_2___testo></div>
<div><label>Indirizzo completo di residenza *</label><textarea id=DatiAddizionaliPrenotante_3___testo></textarea></div>
<div><label>Stato civile *</label><select id=ddls_4><option value=''><option>Celibe<option>Nubile<option>Coniugato/a</select></div>
<div><label>Statura in cm</label><input id=h></div>
<div><label>Cognome dei figli</label><input id=trap></div>
<div><label>Squadra del cuore</label><input id=extra></div>
<div><label>Documento d'identità (PDF) *</label><input type=file id=File_0></div>
<div><label>Prova di residenza *</label><input type=file id=File_1></div>
<div><label>Note</label><textarea id=BookingNotes></textarea></div>{OTP if otp else ''}
<label><input type=checkbox id=PrivacyCheck> Ho letto l'informativa</label><button type=button id=btnAvanti>Avanti</button></form>"""
SP = HEAD + """<script src=/bundles/jquery></script><form id=bookingForm action=/Services/Booking/24 method=post>
<div><label for=typeofbookingddl>Tipo de reserva</label><select id=typeofbookingddl></select></div><div id=infoapplicant style=display:none>
<div><label>Estado civil *</label><select id=ddls_0><option value=''>Selecione</select></div>
<div><label>Número de filhos menores de idade *</label><input id=D_1></div>
<div><label>Cor dos olhos</label><select id=ddls_4><option value=''>Selecione</select></div>
<div><label>Altura em cm</label><input id=D_5></div><div><label>Endereço de residência completo *</label><input id=D_6></div>
<div><label>Outra/a nacionalidade/s</label><input id=D_7></div>
<div><label>Documento de identidade e comprovante de residência *</label><input type=file id=File_0></div></div>
<div><label>OTP</label><input id=otp-input name=OtpInput><button type=button id=otp-send>Envie um novo código</button></div>
<label><input type=checkbox id=PrivacyCheck> Eu li e aceito</label><button type=button id=btnAvanti>Avançar</button></form>
<script>const T="<option value=''>Selecione<option value=1>Agendamento único<option value=2>Agendamento múltiplo";
typeofbookingddl.onchange=()=>{infoapplicant.style.display=typeofbookingddl.value?'':'none'};
setTimeout(()=>{typeofbookingddl.innerHTML=T},1000);setTimeout(()=>{typeofbookingddl.innerHTML=T;typeofbookingddl.value='';infoapplicant.style.display='none'},2500);
setTimeout(()=>{ddls_0.innerHTML="<option value=''>Selecione<option value=13>Casado/a<option value=16>Solteiro/Solteira<option value=17>Separado/a"},3000)</script>"""
CAL = HEAD + """<div id=datetimepicker><table><tr><th class=dtpicker-next id=nx><span title="Next Month">&gt;</span></th></tr><tbody id=mb><tr><td class=day>1<td class=day>2</tbody></table></div>
<div id=s></div><button id=btnPrenotaNoOtp>Reservar</button>
<script>let tries=0;const F=(id,t,n,c='')=>`<div class='fascia ${c}' id=${id}><div><div class=dot></div><span>${t}</span><br><span>(${n})</span></div></div>`;
document.addEventListener('click',e=>{const t=e.target,f=t.closest('.fascia');
if(t.closest('#nx'))mb.innerHTML="<tr><td class=day>1<td class='day availableDay' id=d2>2<td class='day availableDay'>3</tr>";
if(t.id==='d2')s.innerHTML=F('f1','09:00 - 09:30',3)+F('f2','09:30 - 10:00',5)+F('f3','10:00 - 10:30',0,'notAvailableFascia')+F('f4','10:30 - 11:00',2);
if(f){document.querySelectorAll('.fascia').forEach(x=>x.classList.remove('act'));f.classList.add('act')}
if(t.id==='btnPrenotaNoOtp')document.body.insertAdjacentHTML('beforeend',tries++?"<div class=jconfirm>Inserire codice<input id=idOtp><button>OK</button></div>":"<div class=jconfirm>Erro! Horário indisponível</div>")})</script>"""
FULL = SERVICES + "<div class=jconfirm>All appointments for this service are currently booked.</div>"
PAGES = {"/Services": SERVICES, "/Services/Full": FULL, "/Services/Booking/22": form(True), "/Services/Booking/23": form(False),
         "/Services/Booking/24": SP, "/BookingCalendar": CAL,
         "/UserArea": HEAD + "Mario Rossi", "/Services/Blocked": "<body>Access temporarily restricted"}

def node(code):
    r = subprocess.run(["node", "-e", "require('./src/schedule.js');require('./src/match.js');const a=require('assert');" + code], cwd=ROOT, capture_output=True, text=True)
    assert r.returncode == 0, r.stderr
node("""const n=PPSchedule.nextOpening,u=Date.UTC,c={weekday:1,time:'16:00'};
a.equal(n(u(2026,11,8,0,6),c),u(2026,11,14,19));            // seg 7/12 21:06 -> seg 14/12 16h
a.equal(n(u(2026,11,14,18,59),c),u(2026,11,14,19));
a.equal(n(u(2026,11,14,19,10),c,20),u(2026,11,14,19));      // ainda na tolerância
a.equal(n(u(2026,11,14,19,21),c,20),u(2026,11,21,19));
a.equal(n(u(2026,11,15,1),{weekday:1,time:'23:00'}),u(2026,11,15,2)); // vira o dia em UTC
const m=PPMatch.answerFor,s=(label,options)=>({label,kind:'select',options}),yn=['','Sim','Não'];
a.deepEqual(m(s('Tem filhos menores?',yn),{children:'2'}),{index:1});
a.deepEqual(m(s('Estado civil',['','Solteiro(a)','Casado(a)']),{marital:'solteira'}),{index:1});
a(m(s('Você não tem filhos?',yn),{children:'0'}).skip); a(m({label:'Indirizzo e telefono',kind:'text'},{address:'x',phone:'1'}).skip);
a(m({label:'Indirizzo e-mail',kind:'text'},{address:'x'}).skip); a(m({label:'Indirizzo',kind:'text',maxLength:2},{address:'xyz'}).skip);
a.deepEqual(m({label:'Nome da mãe *',kind:'text'},{custom:[{q:'nome da mae',a:'Ana'}]}),{value:'Ana'});
a.deepEqual(m(s('Tipo de reserva',['','Agendamento único','Agendamento múltiplo']),{}),{index:1});
a.deepEqual(m(s('Cor dos olhos',['','Azul','Castanho']),{eyes:'castanhos'}),{index:2});
a.deepEqual(m(s('Estado civil *',['','Casado/a','Solteiro/Solteira','Separado/a']),{marital:'solteiro'}),{index:2});
a.equal(PPMatch.keyFor('Cor dos olhos'),'eyes'); a.equal(PPMatch.keyFor('Squadra del cuore'),null);
const docs={docs:[{data:'x',keywords:'identidade'},{data:'y',keywords:'residencia'},{data:'z',all:true}]},up=(label,uploads)=>m({label,kind:'file',uploads},docs).doc.data;
a.equal(up('Documento de identidade e comprovante de residência *',1),'z'); a.equal(up('Documento de identidade',2),'x');""")
print("ok  horário e respostas")

with sync_playwright() as pw, tempfile.TemporaryDirectory() as tmp:
    ctx = pw.chromium.launch_persistent_context(tmp, channel="chromium", headless=True, viewport={"width": 1100, "height": 900},
        args=[f"--disable-extensions-except={ROOT}", f"--load-extension={ROOT}"])
    hits = []
    def serve(route):
        path = route.request.url[len(B):].split("?")[0]; hits.append(path)
        if path == "/bundles/jquery":
            return route.fulfill(status=200 if hits.count(path) > 1 else 503, body="window.jQuery=function(){}", content_type="text/javascript")
        route.fulfill(status=200 if path in PAGES else 404, body=PAGES.get(path, ""), content_type="text/html",
            headers={"date": email.utils.formatdate(time.time() + 60, usegmt=True)} if path == "/robots.txt" else None)
    ctx.route(B + "/**", serve)
    sw = ctx.service_workers[0] if ctx.service_workers else ctx.wait_for_event("serviceworker")
    ext = sw.url.split("/src/")[0]
    get = lambda k: sw.evaluate("k=>chrome.storage.local.get(k).then(x=>x[k])", k)

    o = ctx.new_page(); errs = []; o.on("pageerror", lambda e: errs.append(str(e)))
    o.goto(ext + "/src/options.html"); o.wait_for_selector("#docs input[type=file]")
    for k, v in {"address": "Rua Exemplo 10, São Paulo", "height": "175", "children": "0", "nationality": "Brasileira", "private": "Rossi"}.items(): o.fill(f"[name={k}]", v)
    o.select_option("[name=marital]", "solteiro"); o.select_option("[name=expiredPassport]", "nao"); o.select_option("[name=eyes]", "castanhos")
    pdf = {"name": "rg.pdf", "mimeType": "application/pdf", "buffer": b"%PDF-teste"}
    for i in (0, 1, 2):
        o.locator("#docs input[type=file]").nth(i).set_input_files(pdf | {"name": ["rg.pdf", "conta.pdf", "tudo.pdf"][i]})
        expect(o.locator("#docs button")).to_have_count(i + 1)
    o.click("#f button.p"); expect(o.locator("#st")).to_contain_text("Salvo")
    o.screenshot(path="/tmp/options.png", full_page=True)
    assert len(sw.evaluate("chrome.alarms.getAll()")) == 2
    print("ok  opções salvas e 2 avisos agendados")

    p = ctx.new_page(); p.on("pageerror", lambda e: errs.append(str(e)))
    outline = lambda sel: p.eval_on_selector(sel, "e=>e.style.outlineColor")
    p.goto(B + "/Services"); p.wait_for_timeout(700)
    assert outline('a[href$="22"]') and not outline('a[href$="11"]'); p.screenshot(path="/tmp/services.png")
    assert 58e3 < get("clock")["offset"] < 62e3, get("clock")  # servidor simulado 60 s adiantado
    print("ok  acerta o relógio e destaca só o primeiro passaporte")
    p.goto(B + "/Services/Full"); p.wait_for_timeout(700); assert get("booked")["n"] == 1, get("booked")
    print("ok  conta o lotado")

    for n, has_otp in ((22, True), (23, False)):
        p.goto(f"{B}/Services/Booking/{n}"); p.wait_for_timeout(900)
        v = p.evaluate("""()=>({pass:ddls_0.value,kids:ddls_1.value,n:DatiAddizionaliPrenotante_2___testo.value,addr:DatiAddizionaliPrenotante_3___testo.value,
          civ:ddls_4.value,h:h.value,trap:trap.value,extra:extra.value,notes:BookingNotes.value,f0:File_0.files[0]?.name,f1:File_1.files[0]?.name,priv:PrivacyCheck.checked,ev})""")
        assert v == {"pass": "No", "kids": "No", "n": "0", "addr": "Rua Exemplo 10, São Paulo", "civ": "Celibe", "h": "175", "trap": "", "extra": "",
                     "notes": "", "f0": "rg.pdf", "f1": "conta.pdf", "priv": False, "ev": []}, v
        assert p.evaluate("File_0.files[0].text()") == "%PDF-teste"
        if has_otp: assert p.input_value("#otp-input") == ""
    p.screenshot(path="/tmp/form.png")
    p.fill("#h", ""); p.evaluate("bookingForm.append(document.createElement('hr'))"); p.wait_for_timeout(400)
    assert p.input_value("#h") == ""
    print("ok  preenche, não mexe em privacidade/OTP, não clica e não sobrescreve o usuário")

    p.goto(f"{B}/Services/Booking/24"); p.wait_for_timeout(8500)
    v = p.evaluate("""()=>({t:typeofbookingddl.value,civ:ddls_0.value,eyes:ddls_4.value,kids:D_1.value,h:D_5.value,addr:D_6.value,nat:D_7.value,
      f0:File_0.files[0]?.name,shown:infoapplicant.style.display,jq:!!window.jQuery,ev})""")
    assert v == {"t": "1", "civ": "16", "eyes": "23", "kids": "0", "h": "175", "addr": "Rua Exemplo 10, São Paulo", "nat": "Brasileira",
                 "f0": "tudo.pdf", "shown": "", "jq": True, "ev": []}, v
    assert hits.count("/bundles/jquery") == 2, hits
    print("ok  listas atrasadas, lista zerada, um anexo só e jQuery consertado")

    p.goto(B + "/BookingCalendar"); p.wait_for_timeout(500); assert outline("#nx") and p.evaluate("ev.length") == 0
    p.click("#nx"); p.wait_for_timeout(400); assert outline("#d2")
    p.click("#d2"); p.wait_for_timeout(400); assert outline("#f2") and not outline("#f1") and not outline("#d2")
    p.click("#f2"); p.wait_for_timeout(400); assert outline("#btnPrenotaNoOtp")
    quiet = "()=>new Promise(r=>{let n=0;const o=new MutationObserver(m=>n+=m.length);o.observe(document.body,{attributes:true,subtree:true});setTimeout(()=>{o.disconnect();r(n)},1000)})"
    assert p.evaluate(quiet) == 0, "o painel reescreve o estilo sem parar"
    p.click("#btnPrenotaNoOtp"); p.wait_for_timeout(400); assert outline("#f4") and not outline("#btnPrenotaNoOtp")
    p.click("#f4"); p.click("#btnPrenotaNoOtp"); p.wait_for_timeout(400); assert p.evaluate("document.activeElement.id") == "idOtp"
    assert all(t for _, t in p.evaluate("ev")); print("ok  calendário: próximo mês, horário com mais vagas, outro após Erro, OTP em popup")

    before = len(hits); p.goto(B + "/UserArea"); p.goto(B + "/Services/Blocked"); p.goto(B + "/Services"); p.wait_for_timeout(3000)
    assert hits[before:].count("/robots.txt") == 0 and [h for h in hits[before:] if h != "/robots.txt"] == ["/UserArea", "/Services/Blocked", "/Services"], hits
    print("ok  sem recarga nem consulta automática")

    rec = json.dumps(get("recording"), ensure_ascii=False)
    for s in ("SEGREDO", "Rua Exemplo", "mario@", "Rossi", "175", "rg.pdf", "tudo.pdf"): assert s not in rec, s
    for s in ("ddls_4", "Stato civile", "Celibe", "btnAvanti", "idOtp", "availableDay", "/Services/Booking/22"): assert s in rec, s
    print("ok  gravação tem a estrutura e nenhum dado pessoal do teste")
    o.bring_to_front(); o.click("#wipe"); o.click("#wipe"); expect(o.locator("#st")).to_have_text("Tudo apagado."); assert get("profile") is None
    assert not errs, errs
    ctx.close(); print("TUDO OK")
