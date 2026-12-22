"""Exercise the local app in-process without a browser or external service."""
import http.client
import json
import unittest
import threading
from start import DemoHandler,ThreadingHTTPServer


class Server(unittest.TestCase):
    def test_api(self):
        with ThreadingHTTPServer(("127.0.0.1",0),DemoHandler) as server:
            server.page="hello"
            t=threading.Thread(target=server.serve_forever,daemon=True)
            t.start()
            try:
                c=http.client.HTTPConnection("127.0.0.1",server.server_port,timeout=20)
                c.request("GET","/")
                self.assertEqual(c.getresponse().read(),b"hello")
                headers={"Content-Type":"application/json","Origin":f"http://127.0.0.1:{server.server_port}"}
                c.request("POST","/run",json.dumps(dict(scenario="checkout",custom={
                    "subtotal":101,"member":True,"coupon":True})),headers)
                resp=c.getresponse()
                self.assertEqual(resp.status,200)
                data=json.loads(resp.read())
                self.assertEqual(data["tested"],65)
                self.assertTrue(any(x["merged"]["value"]==-9 for x in data["rows"]))
                c.request("POST","/run",'{"scenario":"quota","explore":true}',headers)
                self.assertEqual(json.loads(c.getresponse().read())["generated"],12)
                c.request("POST","/run",'{"scenario":"checkout","search":true}',headers)
                result=json.loads(c.getresponse().read())
                self.assertEqual(result["boundaries"][0]["fail"],122)
                c.request("POST","/run",'{"scenario":"__workspace__"}',headers)
                self.assertEqual(c.getresponse().status,400)
                c.request("POST","/run",'{"scenario":"bad"}',headers)
                self.assertEqual(c.getresponse().status,400)
                c.request("POST","/run","{}",{**headers,"Origin":"https://example.invalid"})
                self.assertEqual(c.getresponse().status,403)
            finally:
                server.shutdown()
                t.join()
