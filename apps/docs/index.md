---
# https://vitepress.dev/reference/default-theme-home-page
layout: home
hero:
  name: 'Python'
  text: '知识体系与学习笔记'
  tagline: 从基础语法、标准库到 FastAPI 后端与 AI 应用工程，建立一份可运行、可检索的 Python 知识体系。
  image:
    src: /img/xunbei.svg
    alt: Python Docs
  actions:
    - theme: brand
      text: 开始阅读
      link: /intro

features:
  - icon:
      src: /img/pythonBasics.svg
    title: 语言基础与数据结构
    details: 语法变量、数据类型、流程控制、字符串、异常与模块化，以及列表、元组、字典、集合与推导式。
    link: /pythonBasics/basic/syntaxAndVariables

  - icon:
      src: /img/functionsAsync.svg
    title: 函数、迭代与异步
    details: 参数模型、作用域与闭包、装饰器、迭代器、生成器、上下文管理器，以及 async/await 协程语法。
    link: /pythonBasics/functions/functionBasics

  - icon:
      src: /img/oopArchitecture.svg
    title: 面向对象与工程规范
    details: 类与实例、继承多态、魔术方法、属性描述符、抽象基类与协议，以及现代 src 目录布局与工程规范。
    link: /pythonBasics/oop/classesAndInstances

  - icon:
      src: /img/standardLibrary.svg
    title: Python 标准库
    details: 涵盖容器函数、语言工具、时间数学、文件系统、文本数据、日志命令行与并发进程 7 大专题。
    link: /standardLibrary/

  - icon:
      src: /img/fastapiBackend.svg
    title: FastAPI 后端生态
    details: Pydantic v2 数据校验、HTTPX 异步请求、Loguru/Structlog 链路日志与 Pytest 异步单测。
    link: /fastapi/ecosystem/pydantic

  - icon:
      src: /img/aiEngineering.svg
    title: AI 应用工程
    details: 面向大模型接口调用与生产高可用，涵盖 Tenacity 异步重试、指数退避与容错降级实践（持续扩充）。
    link: /aiEngineering/foundation/tenacity
---
