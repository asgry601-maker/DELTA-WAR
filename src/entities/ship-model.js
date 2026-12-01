(function () {
  "use strict";
  window.DeltaWarShipModel = {
    create: function (THREE) {
      var ship = new THREE.Group();
      ship.name = "DELTA_WAR_MODERN_FRIGATE";
      var hullMat = new THREE.MeshPhongMaterial({ color: 0x34495a, shininess: 28, flatShading: true });
      var deckMat = new THREE.MeshPhongMaterial({ color: 0x82919a, shininess: 18, flatShading: true });
      var darkMat = new THREE.MeshPhongMaterial({ color: 0x1b2b38, shininess: 12, flatShading: true });
      var glassMat = new THREE.MeshPhongMaterial({ color: 0x5da6c9, emissive: 0x102c3b, shininess: 70 });
      var lightMat = new THREE.MeshBasicMaterial({ color: 0x75e4d0 });
      function box(parent, w, h, d, x, y, z, material) {
        var mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
        mesh.position.set(x, y, z);
        parent.add(mesh);
        return mesh;
      }

      // Faceted, tapered hull; bow points along local +Z.
      var hullGeometry = new THREE.BufferGeometry();
      var v = [
        -0.15,0,-0.62,  0.15,0,-0.62,  0.13,0.07,0.43,
        -0.15,0,-0.62,  0.13,0.07,0.43, -0.13,0.07,0.43,
        0.15,0,-0.62,  0.095,-0.055,0.46,  0.13,0.07,0.43,
        -0.15,0,-0.62, -0.13,0.07,0.43, -0.095,-0.055,0.46,
        -0.13,0.07,0.43, 0.13,0.07,0.43, 0,-0.045,0.57,
        -0.15,0,-0.62, -0.095,-0.055,0.46, 0.15,0,-0.62,
        0.15,0,-0.62, -0.095,-0.055,0.46, 0.095,-0.055,0.46
      ];
      hullGeometry.setAttribute("position", new THREE.Float32BufferAttribute(v,3));
      hullGeometry.computeVertexNormals();
      var hull = new THREE.Mesh(hullGeometry, hullMat);
      ship.add(hull);

      // Deck and compact superstructure.
      box(ship,0.205,0.018,0.79,0,0.075,-0.045,deckMat);
      box(ship,0.115,0.085,0.22,0,0.135,-0.19,darkMat);
      box(ship,0.105,0.115,0.16,0,0.225,-0.22,deckMat);
      box(ship,0.11,0.052,0.025,0,0.235,-0.125,glassMat);
      box(ship,0.07,0.035,0.095,0,0.31,-0.24,darkMat);
      box(ship,0.018,0.17,0.018,0,0.34,-0.27,darkMat);
      box(ship,0.11,0.012,0.012,0,0.415,-0.27,deckMat);
      box(ship,0.014,0.055,0.014,0,0.44,-0.27,darkMat);
      // Aft landing deck and simple navigation lights.
      box(ship,0.19,0.012,0.19,0,0.088,-0.43,darkMat);
      var port = new THREE.Mesh(new THREE.SphereGeometry(0.012,6,5), lightMat);
      port.position.set(-0.115,0.105,0.12); ship.add(port);
      var starboard = port.clone(); starboard.position.x=0.115; ship.add(starboard);
      ship.userData.kind = "ship";
      ship.userData.className = "Light frigate";
      ship.userData.forwardAxis = "+Z";
      ship.scale.setScalar(1);
      return ship;
    }
  };
})();