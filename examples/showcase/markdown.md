# Release notes

[[toc]]

## Text

Fixes API-91 and #12, thanks @mara. See [[Getting started]] or [[Setup|the setup page]].
The accent is `#6a48d7`, the ink `rgb(21, 17, 13)`. Press <kbd>Ctrl</kbd>+<kbd>K</kbd>.
A footnote.[^1]

> [!TIP]
> Every block below draws on the page, in the page's theme.

https://example.com/acme/tools/blob/0123456789abcdef0123456789abcdef01234567/cmd/main.go#L3-L6

[^1]: Footnotes take the page's words.

## Mermaid

```mermaid
flowchart LR
  push[Push] --> index{Indexed?}
  index -->|yes| search[Search]
  index -->|no| queue[Queue]
```

## Graphviz

```dot
digraph G {
  rankdir=LR;
  node [shape=box];
  push -> objects -> refs;
  push -> audit;
}
```

## PlantUML

```plantuml
@startuml
title Push
actor Developer
Developer -> Server : git push
Server -> Storage : write objects
Server -> Database : compare and set ref
Database --> Server : ok
@enduml
```

```plantuml
class Repository {
  name: string
  refs(): Ref[]
}
class Ref
Repository "1" *-- "many" Ref
```

## WaveDrom

```wavedrom
{ signal: [
  { name: "clk",  wave: "p......" },
  { name: "bus",  wave: "x.34.5x", data: ["head", "body", "tail"] },
  { name: "wire", wave: "0.1..0." }
], head: { text: "A write on the bus" } }
```

## Vega-Lite

```vega-lite
{
  "description": "Pushes per day",
  "data": { "values": [
    { "day": "Mon", "pushes": 28 }, { "day": "Tue", "pushes": 55 }, { "day": "Wed", "pushes": 43 },
    { "day": "Thu", "pushes": 91 }, { "day": "Fri", "pushes": 81 }
  ] },
  "mark": "bar",
  "encoding": {
    "x": { "field": "day", "type": "nominal", "sort": null },
    "y": { "field": "pushes", "type": "quantitative" }
  }
}
```

## Vega

```vega
{
  "description": "A line",
  "width": 300, "height": 120,
  "data": [{ "name": "t", "values": [{ "x": 0, "y": 1 }, { "x": 1, "y": 3 }, { "x": 2, "y": 2 }, { "x": 3, "y": 5 }] }],
  "scales": [
    { "name": "x", "type": "linear", "range": "width", "domain": { "data": "t", "field": "x" } },
    { "name": "y", "type": "linear", "range": "height", "domain": { "data": "t", "field": "y" } }
  ],
  "axes": [{ "orient": "bottom", "scale": "x" }, { "orient": "left", "scale": "y" }],
  "marks": [{ "type": "line", "from": { "data": "t" }, "encode": { "enter": {
    "x": { "scale": "x", "field": "x" }, "y": { "scale": "y", "field": "y" }, "strokeWidth": { "value": 2 }
  } } }]
}
```

## Nomnoml

```nomnoml
#title: Storage
[Push]->[Objects|SeaweedFS]
[Push]->[Refs|MongoDB]
[Refs]-->[Audit log]
```

## BPMN

```bpmn
<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI" xmlns:dc="http://www.omg.org/spec/DD/20100524/DC" xmlns:di="http://www.omg.org/spec/DD/20100524/DI" id="d">
  <bpmn:process id="p" name="Review a pull request">
    <bpmn:startEvent id="s" name="Opened"><bpmn:messageEventDefinition/></bpmn:startEvent>
    <bpmn:userTask id="t" name="Review the change" />
    <bpmn:exclusiveGateway id="g" name="Approved?" />
    <bpmn:serviceTask id="m" name="Merge" />
    <bpmn:endEvent id="e" name="Merged" />
    <bpmn:endEvent id="c" name="Closed"><bpmn:terminateEventDefinition/></bpmn:endEvent>
    <bpmn:sequenceFlow id="f1" sourceRef="s" targetRef="t" />
    <bpmn:sequenceFlow id="f2" sourceRef="t" targetRef="g" />
    <bpmn:sequenceFlow id="f3" sourceRef="g" targetRef="m" name="yes" />
    <bpmn:sequenceFlow id="f4" sourceRef="g" targetRef="c" name="no" />
    <bpmn:sequenceFlow id="f5" sourceRef="m" targetRef="e" />
  </bpmn:process>
  <bpmndi:BPMNDiagram id="dg"><bpmndi:BPMNPlane id="pl" bpmnElement="p">
    <bpmndi:BPMNShape id="s_di" bpmnElement="s"><dc:Bounds x="100" y="100" width="36" height="36" /></bpmndi:BPMNShape>
    <bpmndi:BPMNShape id="t_di" bpmnElement="t"><dc:Bounds x="190" y="78" width="100" height="80" /></bpmndi:BPMNShape>
    <bpmndi:BPMNShape id="g_di" bpmnElement="g"><dc:Bounds x="345" y="93" width="50" height="50" /></bpmndi:BPMNShape>
    <bpmndi:BPMNShape id="m_di" bpmnElement="m"><dc:Bounds x="450" y="78" width="100" height="80" /></bpmndi:BPMNShape>
    <bpmndi:BPMNShape id="e_di" bpmnElement="e"><dc:Bounds x="610" y="100" width="36" height="36" /></bpmndi:BPMNShape>
    <bpmndi:BPMNShape id="c_di" bpmnElement="c"><dc:Bounds x="352" y="220" width="36" height="36" /></bpmndi:BPMNShape>
    <bpmndi:BPMNEdge id="f1_di" bpmnElement="f1"><di:waypoint x="136" y="118" /><di:waypoint x="190" y="118" /></bpmndi:BPMNEdge>
    <bpmndi:BPMNEdge id="f2_di" bpmnElement="f2"><di:waypoint x="290" y="118" /><di:waypoint x="345" y="118" /></bpmndi:BPMNEdge>
    <bpmndi:BPMNEdge id="f3_di" bpmnElement="f3"><di:waypoint x="395" y="118" /><di:waypoint x="450" y="118" /></bpmndi:BPMNEdge>
    <bpmndi:BPMNEdge id="f4_di" bpmnElement="f4"><di:waypoint x="370" y="143" /><di:waypoint x="370" y="220" /></bpmndi:BPMNEdge>
    <bpmndi:BPMNEdge id="f5_di" bpmnElement="f5"><di:waypoint x="550" y="118" /><di:waypoint x="610" y="118" /></bpmndi:BPMNEdge>
  </bpmndi:BPMNPlane></bpmndi:BPMNDiagram>
</bpmn:definitions>
```

## ABC

```abc
X:1
T:Speed the Plough
M:4/4
L:1/8
K:G
|:GABc dedB|dedB dedB|c2ec B2dB|c2A2 A2BA|
GABc dedB|dedB dedB|c2ec B2dB|A2F2 G4:|
```

## Map

```geojson
{ "type": "FeatureCollection", "features": [
  { "type": "Feature", "properties": { "name": "Berlin" }, "geometry": { "type": "Point", "coordinates": [13.405, 52.52] } },
  { "type": "Feature", "properties": { "name": "Vienna" }, "geometry": { "type": "Point", "coordinates": [16.373, 48.208] } },
  { "type": "Feature", "properties": { "name": "Route" }, "geometry": { "type": "LineString", "coordinates": [[13.405, 52.52], [14.42, 50.08], [16.373, 48.208]] } },
  { "type": "Feature", "properties": { "name": "Area" }, "geometry": { "type": "Polygon", "coordinates": [[[12, 49], [15, 49], [15, 51], [12, 51], [12, 49]]] } }
] }
```

## 3D model

```stl
solid wedge
facet normal 0 0 -1
 outer loop
  vertex 0 0 0
  vertex 10 0 0
  vertex 0 10 0
 endloop
endfacet
facet normal 0 -1 0
 outer loop
  vertex 0 0 0
  vertex 10 0 0
  vertex 0 0 10
 endloop
endfacet
facet normal -1 0 0
 outer loop
  vertex 0 0 0
  vertex 0 10 0
  vertex 0 0 10
 endloop
endfacet
facet normal 1 1 1
 outer loop
  vertex 10 0 0
  vertex 0 10 0
  vertex 0 0 10
 endloop
endfacet
endsolid wedge
```

## Data

```csv
repository,language,stars
sideways-ui,TypeScript,1204
"api, gateway",Go,87
שלום,Hebrew,3
```

## Code

```diff
- const old = 1;
+ const value = 2;
```

$$
\sum_{k=1}^n k = \frac{n(n+1)}{2}
$$
