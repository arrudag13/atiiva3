// server.ts
import express from "express";
import crypto3 from "crypto";
import dotenv from "dotenv";
import path3 from "path";
import fs3 from "fs";
import { fileURLToPath as fileURLToPath3 } from "url";
import swaggerUi from "swagger-ui-express";
import { GoogleGenAI as GoogleGenAI2 } from "@google/genai";
import { z as z2 } from "zod";

// src/data/additionalFictionalClasses.ts
var ADDITIONAL_CLASSES = [
  {
    id: "class-6",
    name: "Turma 202 - Guardi\xF5es da Palavra",
    teacher_id: "teacher-1",
    grade_level: "2\xBA Ano (Fundamental I)",
    shift: "Vespertino",
    academic_year: 2026,
    school_id: "org-1",
    school_name: "Escola Municipal de Tempo Integral Futuro Ativo"
  },
  {
    id: "class-7",
    name: "Turma 302 - Cientistas da Natureza",
    teacher_id: "teacher-2",
    grade_level: "3\xBA e 4\xBA Ano (Fundamental I)",
    shift: "Matutino",
    academic_year: 2026,
    school_id: "org-1",
    school_name: "Escola Municipal de Tempo Integral Futuro Ativo"
  },
  {
    id: "class-8",
    name: "Turma 502 - Astronautas do Racioc\xEDnio",
    teacher_id: "teacher-1",
    grade_level: "5\xBA Ano (Fundamental I)",
    shift: "Integral",
    academic_year: 2026,
    school_id: "org-2",
    school_name: "Col\xE9gio Experimental Inova\xE7\xE3o Pedag\xF3gica"
  }
];
var ADDITIONAL_STUDENTS = [
  // ==========================================
  // TURMA 202 - Guardiões da Palavra (20 Alunos)
  // ==========================================
  {
    id: "std-601",
    name: "Mariana Silva Rocha",
    class_id: "class-6",
    current_level: "Desbravador",
    avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Mariana%20Silva%20Rocha",
    registration_number: "2026-601",
    birth_date: "2019-03-15",
    age: 7,
    last_assessment_score: 86,
    mastered_skills: ["L1", "L2", "L3", "MA1", "H1"]
  },
  {
    id: "std-602",
    name: "Enzo Gabriel Oliveira",
    class_id: "class-6",
    current_level: "Desbravador",
    avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Enzo%20Gabriel%20Oliveira",
    registration_number: "2026-602",
    birth_date: "2018-10-22",
    age: 8,
    last_assessment_score: 82,
    mastered_skills: ["L1", "L3", "MA1", "MA2", "H1"]
  },
  {
    id: "std-603",
    name: "Helena Costa Barbosa",
    class_id: "class-6",
    current_level: "Mochileiro",
    avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Helena%20Costa%20Barbosa",
    registration_number: "2026-603",
    birth_date: "2018-05-14",
    age: 8,
    last_assessment_score: 91,
    mastered_skills: ["L1", "L2", "L3", "L5", "MA1", "MA2", "H6"]
  },
  {
    id: "std-604",
    name: "Pedro Henrique Santos",
    class_id: "class-6",
    current_level: "Desbravador",
    avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Pedro%20Henrique%20Santos",
    registration_number: "2026-604",
    birth_date: "2019-01-29",
    age: 7,
    last_assessment_score: 79,
    mastered_skills: ["L1", "MA1", "H1", "H2"]
  },
  {
    id: "std-605",
    name: "Isabella Ferreira Lima",
    class_id: "class-6",
    current_level: "Mochileiro",
    avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Isabella%20Ferreira%20Lima",
    registration_number: "2026-605",
    birth_date: "2018-08-08",
    age: 8,
    last_assessment_score: 89,
    mastered_skills: ["L1", "L2", "L5", "MA1", "MA3", "H1", "H6"]
  },
  {
    id: "std-606",
    name: "Arthur Ramos Guimar\xE3es",
    class_id: "class-6",
    current_level: "Desbravador",
    avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Arthur%20Ramos%20Guimar%C3%A3es",
    registration_number: "2026-606",
    birth_date: "2019-06-11",
    age: 7,
    last_assessment_score: 84,
    mastered_skills: ["L1", "L3", "MA1", "MA2"]
  },
  {
    id: "std-607",
    name: "Valentina Pereira Dias",
    class_id: "class-6",
    current_level: "Mochileiro",
    avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Valentina%20Pereira%20Dias",
    registration_number: "2026-607",
    birth_date: "2018-11-03",
    age: 8,
    last_assessment_score: 93,
    mastered_skills: ["L1", "L2", "L3", "L5", "MA1", "MA2", "MA3", "H6"]
  },
  {
    id: "std-608",
    name: "Bernardo Lima Castro",
    class_id: "class-6",
    current_level: "Desbravador",
    avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Bernardo%20Lima%20Castro",
    registration_number: "2026-608",
    birth_date: "2018-04-19",
    age: 8,
    last_assessment_score: 77,
    mastered_skills: ["L1", "L3", "MA1"]
  },
  {
    id: "std-609",
    name: "Lorena Martins Souza",
    class_id: "class-6",
    current_level: "Mochileiro",
    avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Lorena%20Martins%20Souza",
    registration_number: "2026-609",
    birth_date: "2019-02-25",
    age: 7,
    last_assessment_score: 88,
    mastered_skills: ["L1", "L2", "L5", "MA1", "MA2", "H1"]
  },
  {
    id: "std-610",
    name: "Theo Rocha Albuquerque",
    class_id: "class-6",
    current_level: "Desbravador",
    avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Theo%20Rocha%20Albuquerque",
    registration_number: "2026-610",
    birth_date: "2018-09-17",
    age: 8,
    last_assessment_score: 81,
    mastered_skills: ["L1", "MA1", "MA2", "H2"]
  },
  {
    id: "std-611",
    name: "Alice Barbosa Meireles",
    class_id: "class-6",
    current_level: "Mochileiro",
    avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Alice%20Barbosa%20Meireles",
    registration_number: "2026-611",
    birth_date: "2018-07-06",
    age: 8,
    last_assessment_score: 94,
    mastered_skills: ["L1", "L2", "L3", "L5", "L9", "MA1", "MA2", "MA3", "H6"]
  },
  {
    id: "std-612",
    name: "Heitor Ribeiro Gomes",
    class_id: "class-6",
    current_level: "Desbravador",
    avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Heitor%20Ribeiro%20Gomes",
    registration_number: "2026-612",
    birth_date: "2019-04-18",
    age: 7,
    last_assessment_score: 83,
    mastered_skills: ["L1", "L2", "MA1", "H1"]
  },
  {
    id: "std-613",
    name: "Manuela Cavalcanti Neto",
    class_id: "class-6",
    current_level: "Desbravador",
    avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Manuela%20Cavalcanti%20Neto",
    registration_number: "2026-613",
    birth_date: "2018-12-01",
    age: 8,
    last_assessment_score: 85,
    mastered_skills: ["L1", "L3", "MA1", "MA2", "H1"]
  },
  {
    id: "std-614",
    name: "Davi Lucas Almeida",
    class_id: "class-6",
    current_level: "Mochileiro",
    avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Davi%20Lucas%20Almeida",
    registration_number: "2026-614",
    birth_date: "2018-03-30",
    age: 8,
    last_assessment_score: 90,
    mastered_skills: ["L1", "L2", "L3", "L5", "MA1", "MA2", "H6"]
  },
  {
    id: "std-615",
    name: "Cec\xEDlia Gomes Moreira",
    class_id: "class-6",
    current_level: "Desbravador",
    avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Cec%C3%ADlia%20Gomes%20Moreira",
    registration_number: "2026-615",
    birth_date: "2019-05-12",
    age: 7,
    last_assessment_score: 80,
    mastered_skills: ["L1", "MA1", "H1"]
  },
  {
    id: "std-616",
    name: "Samuel Castro Silveira",
    class_id: "class-6",
    current_level: "Desbravador",
    avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Samuel%20Castro%20Silveira",
    registration_number: "2026-616",
    birth_date: "2018-06-27",
    age: 8,
    last_assessment_score: 78,
    mastered_skills: ["L1", "L2", "MA1", "H2"]
  },
  {
    id: "std-617",
    name: "J\xFAlia Monteiro Vieira",
    class_id: "class-6",
    current_level: "Mochileiro",
    avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=J%C3%BAlia%20Monteiro%20Vieira",
    registration_number: "2026-617",
    birth_date: "2018-02-14",
    age: 8,
    last_assessment_score: 92,
    mastered_skills: ["L1", "L2", "L3", "L5", "MA1", "MA3", "H1", "H6"]
  },
  {
    id: "std-618",
    name: "Murilo Cardoso Dantas",
    class_id: "class-6",
    current_level: "Desbravador",
    avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Murilo%20Cardoso%20Dantas",
    registration_number: "2026-618",
    birth_date: "2019-08-20",
    age: 7,
    last_assessment_score: 85,
    mastered_skills: ["L1", "L3", "MA1", "MA2"]
  },
  {
    id: "std-619",
    name: "Elo\xE1 Nogueira Farias",
    class_id: "class-6",
    current_level: "Desbravador",
    avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Elo%C3%A1%20Nogueira%20Farias",
    registration_number: "2026-619",
    birth_date: "2018-11-15",
    age: 8,
    last_assessment_score: 87,
    mastered_skills: ["L1", "L2", "L3", "MA1", "H1"]
  },
  {
    id: "std-620",
    name: "Benjamin Vieira Pires",
    class_id: "class-6",
    current_level: "Mochileiro",
    avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Benjamin%20Vieira%20Pires",
    registration_number: "2026-620",
    birth_date: "2018-01-23",
    age: 8,
    last_assessment_score: 89,
    mastered_skills: ["L1", "L2", "L5", "MA1", "MA2", "H6"]
  },
  // ==========================================
  // TURMA 302 - Cientistas da Natureza (20 Alunos)
  // ==========================================
  {
    id: "std-701",
    name: "Gabriel Nogueira Prado",
    class_id: "class-7",
    current_level: "Mochileiro",
    avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Gabriel%20Nogueira%20Prado",
    registration_number: "2026-701",
    birth_date: "2017-04-10",
    age: 9,
    last_assessment_score: 87,
    mastered_skills: ["L1", "L2", "L5", "L9", "MA1", "MA3", "MA9", "H6"]
  },
  {
    id: "std-702",
    name: "L\xEDvia Duarte Antunes",
    class_id: "class-7",
    current_level: "Navegador",
    avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=L%C3%ADvia%20Duarte%20Antunes",
    registration_number: "2026-702",
    birth_date: "2017-09-02",
    age: 9,
    last_assessment_score: 95,
    mastered_skills: ["L1", "L2", "L9", "L13", "L38", "MA1", "MA9", "MA15", "MA26", "H6", "H11"]
  },
  {
    id: "std-703",
    name: "Mateus Vasconcelos Rios",
    class_id: "class-7",
    current_level: "Mochileiro",
    avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Mateus%20Vasconcelos%20Rios",
    registration_number: "2026-703",
    birth_date: "2017-06-18",
    age: 9,
    last_assessment_score: 84,
    mastered_skills: ["L1", "L2", "L3", "L9", "MA1", "MA7", "MA9", "H1", "H6"]
  },
  {
    id: "std-704",
    name: "Beatriz Fontes Cunha",
    class_id: "class-7",
    current_level: "Navegador",
    avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Beatriz%20Fontes%20Cunha",
    registration_number: "2026-704",
    birth_date: "2016-11-25",
    age: 10,
    last_assessment_score: 93,
    mastered_skills: ["L1", "L2", "L13", "L38", "MA1", "MA9", "MA15", "H6", "H11"]
  },
  {
    id: "std-705",
    name: "Felipe Camargo Leite",
    class_id: "class-7",
    current_level: "Desbravador",
    avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Felipe%20Camargo%20Leite",
    registration_number: "2026-705",
    birth_date: "2017-08-14",
    age: 9,
    last_assessment_score: 78,
    mastered_skills: ["L1", "L3", "L5", "MA1", "MA2", "H1"]
  },
  {
    id: "std-706",
    name: "Clara Medeiros Sales",
    class_id: "class-7",
    current_level: "Mochileiro",
    avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Clara%20Medeiros%20Sales",
    registration_number: "2026-706",
    birth_date: "2017-03-30",
    age: 9,
    last_assessment_score: 89,
    mastered_skills: ["L1", "L2", "L5", "L9", "L13", "MA1", "MA3", "MA9", "H6"]
  },
  {
    id: "std-707",
    name: "Thiago Brand\xE3o Tavares",
    class_id: "class-7",
    current_level: "Navegador",
    avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Thiago%20Brand%C3%A3o%20Tavares",
    registration_number: "2026-707",
    birth_date: "2016-12-07",
    age: 10,
    last_assessment_score: 92,
    mastered_skills: ["L1", "L2", "L13", "L38", "MA1", "MA9", "MA15", "MA26", "H6", "H7"]
  },
  {
    id: "std-708",
    name: "Sophia Macedo Lins",
    class_id: "class-7",
    current_level: "Mochileiro",
    avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Sophia%20Macedo%20Lins",
    registration_number: "2026-708",
    birth_date: "2017-05-21",
    age: 9,
    last_assessment_score: 86,
    mastered_skills: ["L1", "L2", "L9", "MA1", "MA7", "MA9", "H1", "H6"]
  },
  {
    id: "std-709",
    name: "Lucas Silveira Campos",
    class_id: "class-7",
    current_level: "Mochileiro",
    avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Lucas%20Silveira%20Campos",
    registration_number: "2026-709",
    birth_date: "2017-10-16",
    age: 9,
    last_assessment_score: 83,
    mastered_skills: ["L1", "L3", "L9", "MA1", "MA3", "MA9", "H6"]
  },
  {
    id: "std-710",
    name: "Laura Farias Resende",
    class_id: "class-7",
    current_level: "Navegador",
    avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Laura%20Farias%20Resende",
    registration_number: "2026-710",
    birth_date: "2016-07-04",
    age: 10,
    last_assessment_score: 96,
    mastered_skills: ["L1", "L2", "L13", "L38", "L42", "MA1", "MA9", "MA15", "MA26", "H6", "H11"]
  },
  {
    id: "std-711",
    name: "Guilherme Toledo Ramos",
    class_id: "class-7",
    current_level: "Desbravador",
    avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Guilherme%20Toledo%20Ramos",
    registration_number: "2026-711",
    birth_date: "2017-02-19",
    age: 9,
    last_assessment_score: 80,
    mastered_skills: ["L1", "L2", "L5", "MA1", "MA2", "H1", "H2"]
  },
  {
    id: "std-712",
    name: "Yasmin Peixoto Muniz",
    class_id: "class-7",
    current_level: "Mochileiro",
    avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Yasmin%20Peixoto%20Muniz",
    registration_number: "2026-712",
    birth_date: "2017-11-11",
    age: 9,
    last_assessment_score: 88,
    mastered_skills: ["L1", "L2", "L9", "L13", "MA1", "MA9", "MA15", "H6"]
  },
  {
    id: "std-713",
    name: "Nicolas Bezerra Maia",
    class_id: "class-7",
    current_level: "Navegador",
    avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Nicolas%20Bezerra%20Maia",
    registration_number: "2026-713",
    birth_date: "2016-09-28",
    age: 10,
    last_assessment_score: 91,
    mastered_skills: ["L1", "L2", "L13", "L38", "MA1", "MA9", "MA15", "H6", "H11"]
  },
  {
    id: "std-714",
    name: "Marina Dornelles Teles",
    class_id: "class-7",
    current_level: "Mochileiro",
    avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Marina%20Dornelles%20Teles",
    registration_number: "2026-714",
    birth_date: "2017-01-15",
    age: 9,
    last_assessment_score: 85,
    mastered_skills: ["L1", "L2", "L5", "L9", "MA1", "MA7", "MA9", "H1"]
  },
  {
    id: "std-715",
    name: "Rafael Siqueira Viana",
    class_id: "class-7",
    current_level: "Mochileiro",
    avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Rafael%20Siqueira%20Viana",
    registration_number: "2026-715",
    birth_date: "2017-07-23",
    age: 9,
    last_assessment_score: 82,
    mastered_skills: ["L1", "L3", "L9", "MA1", "MA9", "H6"]
  },
  {
    id: "std-716",
    name: "Larissa Prado Carvalho",
    class_id: "class-7",
    current_level: "Navegador",
    avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Larissa%20Prado%20Carvalho",
    registration_number: "2026-716",
    birth_date: "2016-05-17",
    age: 10,
    last_assessment_score: 94,
    mastered_skills: ["L1", "L2", "L13", "L38", "MA1", "MA9", "MA15", "MA26", "H6", "H11"]
  },
  {
    id: "std-717",
    name: "Ot\xE1vio Fontoura Sim\xF5es",
    class_id: "class-7",
    current_level: "Desbravador",
    avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Ot%C3%A1vio%20Fontoura%20Sim%C3%B5es",
    registration_number: "2026-717",
    birth_date: "2017-12-03",
    age: 9,
    last_assessment_score: 79,
    mastered_skills: ["L1", "L2", "MA1", "MA3", "H1"]
  },
  {
    id: "std-718",
    name: "Ana Carolina Borges",
    class_id: "class-7",
    current_level: "Mochileiro",
    avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Ana%20Carolina%20Borges",
    registration_number: "2026-718",
    birth_date: "2017-04-29",
    age: 9,
    last_assessment_score: 90,
    mastered_skills: ["L1", "L2", "L9", "L13", "MA1", "MA9", "MA15", "H6", "H7"]
  },
  {
    id: "std-719",
    name: "Leonardo Freire Paiva",
    class_id: "class-7",
    current_level: "Mochileiro",
    avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Leonardo%20Freire%20Paiva",
    registration_number: "2026-719",
    birth_date: "2017-08-08",
    age: 9,
    last_assessment_score: 85,
    mastered_skills: ["L1", "L2", "L5", "L9", "MA1", "MA7", "MA9", "H6"]
  },
  {
    id: "std-720",
    name: "Isadora Brito Chaves",
    class_id: "class-7",
    current_level: "Navegador",
    avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Isadora%20Brito%20Chaves",
    registration_number: "2026-720",
    birth_date: "2016-10-12",
    age: 10,
    last_assessment_score: 92,
    mastered_skills: ["L1", "L2", "L13", "L38", "MA1", "MA9", "MA15", "H6", "H11"]
  },
  // ==========================================
  // TURMA 502 - Astronautas do Raciocínio (20 Alunos)
  // ==========================================
  {
    id: "std-801",
    name: "Gustavo Henrique Bueno",
    class_id: "class-8",
    current_level: "Mergulhador",
    avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Gustavo%20Henrique%20Bueno",
    registration_number: "2026-801",
    birth_date: "2015-05-19",
    age: 11,
    last_assessment_score: 92,
    mastered_skills: ["L1", "L2", "L38", "L52", "L62", "MA15", "MA26", "MA34", "MA44", "H11", "H14"]
  },
  {
    id: "std-802",
    name: "Camila Albuquerque Neves",
    class_id: "class-8",
    current_level: "Alpinista",
    avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Camila%20Albuquerque%20Neves",
    registration_number: "2026-802",
    birth_date: "2014-08-11",
    age: 12,
    last_assessment_score: 96,
    mastered_skills: ["L38", "L52", "L66", "L76", "MA34", "MA44", "MA53", "H14", "H16", "E55"]
  },
  {
    id: "std-803",
    name: "Vin\xEDcius Morais Pontes",
    class_id: "class-8",
    current_level: "Navegador",
    avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Vin%C3%ADcius%20Morais%20Pontes",
    registration_number: "2026-803",
    birth_date: "2015-11-04",
    age: 11,
    last_assessment_score: 88,
    mastered_skills: ["L1", "L13", "L38", "L42", "MA9", "MA15", "MA26", "MA34", "H6", "H11"]
  },
  {
    id: "std-804",
    name: "Rebeca Fonseca Arag\xE3o",
    class_id: "class-8",
    current_level: "Mergulhador",
    avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Rebeca%20Fonseca%20Arag%C3%A3o",
    registration_number: "2026-804",
    birth_date: "2015-02-17",
    age: 11,
    last_assessment_score: 91,
    mastered_skills: ["L1", "L38", "L52", "L62", "L66", "MA15", "MA26", "MA34", "MA44", "H11", "H14"]
  },
  {
    id: "std-805",
    name: "Caio Eduardo Ferraz",
    class_id: "class-8",
    current_level: "Navegador",
    avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Caio%20Eduardo%20Ferraz",
    registration_number: "2026-805",
    birth_date: "2015-09-23",
    age: 11,
    last_assessment_score: 86,
    mastered_skills: ["L1", "L2", "L13", "L38", "MA15", "MA26", "MA34", "H6", "H11"]
  },
  {
    id: "std-806",
    name: "Bianca Aguiar Valente",
    class_id: "class-8",
    current_level: "Aviador",
    avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Bianca%20Aguiar%20Valente",
    registration_number: "2026-806",
    birth_date: "2014-04-30",
    age: 12,
    last_assessment_score: 97,
    mastered_skills: ["L52", "L66", "L76", "L86", "MA34", "MA44", "MA53", "H14", "H16", "E55", "D5"]
  },
  {
    id: "std-807",
    name: "Daniel Sampaio Esteves",
    class_id: "class-8",
    current_level: "Mergulhador",
    avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Daniel%20Sampaio%20Esteves",
    registration_number: "2026-807",
    birth_date: "2015-07-12",
    age: 11,
    last_assessment_score: 90,
    mastered_skills: ["L13", "L38", "L52", "L62", "MA15", "MA26", "MA34", "MA44", "H11", "H14"]
  },
  {
    id: "std-808",
    name: "Helo\xEDsa Figueiredo Moura",
    class_id: "class-8",
    current_level: "Alpinista",
    avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Helo%C3%ADsa%20Figueiredo%20Moura",
    registration_number: "2026-808",
    birth_date: "2014-10-05",
    age: 12,
    last_assessment_score: 94,
    mastered_skills: ["L38", "L52", "L66", "L76", "MA34", "MA44", "MA53", "H14", "H16"]
  },
  {
    id: "std-809",
    name: "Diego Bittencourt Vaz",
    class_id: "class-8",
    current_level: "Navegador",
    avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Diego%20Bittencourt%20Vaz",
    registration_number: "2026-809",
    birth_date: "2015-03-28",
    age: 11,
    last_assessment_score: 85,
    mastered_skills: ["L1", "L13", "L38", "MA15", "MA26", "MA34", "H6", "H11"]
  },
  {
    id: "std-810",
    name: "Carolina Lacerda Pinho",
    class_id: "class-8",
    current_level: "Mergulhador",
    avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Carolina%20Lacerda%20Pinho",
    registration_number: "2026-810",
    birth_date: "2015-12-15",
    age: 11,
    last_assessment_score: 93,
    mastered_skills: ["L1", "L38", "L52", "L62", "L66", "MA15", "MA26", "MA34", "MA44", "H11", "H14"]
  },
  {
    id: "std-811",
    name: "Matheus Cordeiro Assis",
    class_id: "class-8",
    current_level: "Navegador",
    avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Matheus%20Cordeiro%20Assis",
    registration_number: "2026-811",
    birth_date: "2015-06-08",
    age: 11,
    last_assessment_score: 87,
    mastered_skills: ["L1", "L2", "L13", "L38", "MA15", "MA26", "MA34", "H6", "H11"]
  },
  {
    id: "std-812",
    name: "Giovanna Paes Gusm\xE3o",
    class_id: "class-8",
    current_level: "Astronauta",
    avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Giovanna%20Paes%20Gusm%C3%A3o",
    registration_number: "2026-812",
    birth_date: "2014-02-14",
    age: 12,
    last_assessment_score: 99,
    mastered_skills: ["L52", "L66", "L76", "L86", "L95", "MA44", "MA53", "MA62", "H14", "H16", "E55", "D5"]
  },
  {
    id: "std-813",
    name: "Vitor Hugo Castilho",
    class_id: "class-8",
    current_level: "Mergulhador",
    avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Vitor%20Hugo%20Castilho",
    registration_number: "2026-813",
    birth_date: "2015-08-20",
    age: 11,
    last_assessment_score: 89,
    mastered_skills: ["L13", "L38", "L52", "L62", "MA15", "MA26", "MA34", "MA44", "H11"]
  },
  {
    id: "std-814",
    name: "Nicole Barreto Couto",
    class_id: "class-8",
    current_level: "Alpinista",
    avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Nicole%20Barreto%20Couto",
    registration_number: "2026-814",
    birth_date: "2014-11-29",
    age: 12,
    last_assessment_score: 95,
    mastered_skills: ["L38", "L52", "L66", "L76", "MA34", "MA44", "MA53", "H14", "H16", "E55"]
  },
  {
    id: "std-815",
    name: "Rodrigo Diniz Furtado",
    class_id: "class-8",
    current_level: "Navegador",
    avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Rodrigo%20Diniz%20Furtado",
    registration_number: "2026-815",
    birth_date: "2015-01-16",
    age: 11,
    last_assessment_score: 84,
    mastered_skills: ["L1", "L13", "L38", "MA15", "MA26", "MA34", "H6", "H11"]
  },
  {
    id: "std-816",
    name: "Fernanda Guedes Louren\xE7o",
    class_id: "class-8",
    current_level: "Mergulhador",
    avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Fernanda%20Guedes%20Louren%C3%A7o",
    registration_number: "2026-816",
    birth_date: "2015-04-25",
    age: 11,
    last_assessment_score: 91,
    mastered_skills: ["L1", "L38", "L52", "L62", "MA15", "MA26", "MA34", "MA44", "H11", "H14"]
  },
  {
    id: "std-817",
    name: "Marcelo Brand\xE3o Paes",
    class_id: "class-8",
    current_level: "Navegador",
    avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Marcelo%20Brand%C3%A3o%20Paes",
    registration_number: "2026-817",
    birth_date: "2015-10-18",
    age: 11,
    last_assessment_score: 86,
    mastered_skills: ["L1", "L2", "L13", "L38", "MA15", "MA26", "MA34", "H6", "H11"]
  },
  {
    id: "std-818",
    name: "Let\xEDcia Miranda Coimbra",
    class_id: "class-8",
    current_level: "Alpinista",
    avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Let%C3%ADcia%20Miranda%20Coimbra",
    registration_number: "2026-818",
    birth_date: "2014-09-07",
    age: 12,
    last_assessment_score: 94,
    mastered_skills: ["L38", "L52", "L66", "L76", "MA34", "MA44", "MA53", "H14", "H16"]
  },
  {
    id: "std-819",
    name: "Bruno Tavares Amaral",
    class_id: "class-8",
    current_level: "Mergulhador",
    avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Bruno%20Tavares%20Amaral",
    registration_number: "2026-819",
    birth_date: "2015-03-03",
    age: 11,
    last_assessment_score: 89,
    mastered_skills: ["L13", "L38", "L52", "L62", "MA15", "MA26", "MA34", "MA44", "H11"]
  },
  {
    id: "std-820",
    name: "Milena Correia Passos",
    class_id: "class-8",
    current_level: "Aviador",
    avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Milena%20Correia%20Passos",
    registration_number: "2026-820",
    birth_date: "2014-07-22",
    age: 12,
    last_assessment_score: 96,
    mastered_skills: ["L52", "L66", "L76", "L86", "MA34", "MA44", "MA53", "H14", "H16", "E55"]
  }
];

// src/data/seedData.ts
var SEED_ORGANIZATIONS = [
  {
    id: "org-1",
    name: "Escola Municipal de Tempo Integral Futuro Ativo",
    cnpj: "12.345.678/0001-90",
    phone: "(11) 3214-5678",
    email: "contato@futuroativo.edu.br",
    contact_person: "Dra. Maria Helena Guimar\xE3es",
    address: {
      street: "Av. Tiradentes",
      number: "1420",
      neighborhood: "Jardins",
      city: "S\xE3o Paulo",
      state: "SP",
      zipCode: "01042-000"
    },
    created_at: "2026-01-05"
  },
  {
    id: "org-2",
    name: "Col\xE9gio Experimental Inova\xE7\xE3o Pedag\xF3gica",
    cnpj: "98.765.432/0001-10",
    phone: "(21) 2555-8900",
    email: "secretaria@colegioinovacao.edu.br",
    contact_person: "Prof. An\xEDsio Silva",
    address: {
      street: "Rua das Flores",
      number: "350",
      neighborhood: "Botafogo",
      city: "Rio de Janeiro",
      state: "RJ",
      zipCode: "22280-000"
    },
    created_at: "2026-01-12"
  }
];
var SEED_USERS = [
  {
    id: "user-admin",
    name: "Luiz Arruda",
    email: "luiz@atiiva.com",
    googleEmail: "luizarrudag13@gmail.com",
    role: "ADMIN",
    schoolName: "Gest\xE3o Central ATIVA Global",
    avatar: "https://api.dicebear.com/7.x/avataaars/svg?seed=LuizArrudaAdmin",
    specialty: "Administrador Master da Plataforma ATIVA",
    registration_number: "ATV-2026-0001",
    allowedTeams: ["*"],
    status: "active",
    temporaryPassword: "123",
    created_at: "2026-01-10"
  },
  {
    id: "user-mariana",
    name: "Mariana Drummond",
    email: "mariana.drummond@ativa.edu.br",
    role: "COORDENADOR",
    schoolName: "Gest\xE3o Central ATIVA Global",
    avatar: "https://images.unsplash.com/photo-1573497019940-1c28c88b4f3e?w=150&auto=format&fit=crop&q=80",
    specialty: "Coordena\xE7\xE3o Pedag\xF3gica ATIVA",
    registration_number: "ATV-2026-0002",
    allowedTeams: ["*"],
    status: "active",
    temporaryPassword: "123",
    created_at: "2026-01-10"
  },
  {
    id: "user-diretor",
    name: "Dra. Maria Helena Guimar\xE3es",
    email: "diretoria@ativa.edu.br",
    role: "DIRETOR",
    schoolName: "Escola Municipal de Tempo Integral Futuro Ativo",
    avatar: "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150&auto=format&fit=crop&q=80",
    specialty: "Gest\xE3o Escolar e Pol\xEDticas P\xFAblicas ODS 4",
    registration_number: "ATV-2026-0100",
    allowedTeams: ["*"],
    status: "active",
    temporaryPassword: "Ativa@123",
    created_at: "2026-01-15"
  },
  {
    id: "user-coord",
    name: "Prof. Fernando Rocha",
    email: "coordenacao@ativa.edu.br",
    role: "COORDENADOR",
    schoolName: "Escola Municipal de Tempo Integral Futuro Ativo",
    avatar: "https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=150&auto=format&fit=crop&q=80",
    specialty: "Supervis\xE3o Pedag\xF3gica & Articula\xE7\xE3o BNCC",
    registration_number: "ATV-2026-0200",
    allowedTeams: ["class-1", "class-2", "class-3"],
    status: "active",
    temporaryPassword: "Ativa@123",
    created_at: "2026-01-20"
  },
  {
    id: "teacher-1",
    name: "Prof. Carlos Drummond",
    email: "carlos@ativa.edu.br",
    role: "PROFESSOR",
    schoolName: "Escola Municipal de Tempo Integral Futuro Ativo",
    avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80",
    specialty: "Alfabetiza\xE7\xE3o & Letramento (1\xBA ao 3\xBA Ano)",
    registration_number: "ATV-2026-0301",
    allowedTeams: ["class-1", "class-2"],
    status: "active",
    temporaryPassword: "Ativa@123",
    created_at: "2026-02-01"
  },
  {
    id: "teacher-2",
    name: "Profa. Clarice Lispector",
    email: "clarice@ativa.edu.br",
    role: "PROFESSOR",
    schoolName: "Escola Municipal de Tempo Integral Futuro Ativo",
    avatar: "https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=150&auto=format&fit=crop&q=80",
    specialty: "Linguagens, Produ\xE7\xE3o Textual e Matem\xE1tica",
    registration_number: "ATV-2026-0302",
    allowedTeams: ["class-3", "class-4"],
    status: "active",
    temporaryPassword: "Ativa@123",
    created_at: "2026-02-01"
  },
  {
    id: "user-aluno-1",
    name: "Sofia Mendes",
    email: "sofia.mendes@aluno.ativa.edu.br",
    role: "ALUNO",
    schoolName: "Escola Municipal de Tempo Integral Futuro Ativo",
    avatar: "https://images.unsplash.com/photo-1517841905240-472988babdf9?w=150&auto=format&fit=crop&q=80",
    specialty: "N\xEDvel Desbravador \u2022 Foco em Rimas e Contagem",
    studentId: "std-1",
    registration_number: "ATV-2026-1001",
    allowedTeams: ["class-1"],
    status: "active",
    temporaryPassword: "Ativa@123",
    created_at: "2026-02-05"
  },
  {
    id: "user-aluno-2",
    name: "Lucas Silva",
    email: "lucas.silva@aluno.ativa.edu.br",
    role: "ALUNO",
    schoolName: "Escola Municipal de Tempo Integral Futuro Ativo",
    avatar: "https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=150&auto=format&fit=crop&q=80",
    specialty: "N\xEDvel Desbravador \u2022 Leitura de S\xEDlabas",
    studentId: "std-2",
    registration_number: "ATV-2026-1002",
    allowedTeams: ["class-1"],
    status: "active",
    temporaryPassword: "Ativa@123",
    created_at: "2026-02-05"
  },
  {
    id: "user-aluno-luiz",
    name: "Luiz Arruda",
    email: "luiz.aluno@edu.pbh.gov.br",
    role: "ALUNO",
    schoolName: "Escola Municipal de Tempo Integral Futuro Ativo",
    avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Luiz%20Arruda",
    specialty: "Estudante Matriculado \u2022 N\xEDvel Desbravador",
    studentId: "std-luiz-arruda",
    registration_number: "ATV-2026-1003",
    allowedTeams: ["class-1"],
    status: "active",
    temporaryPassword: "123",
    age: 9,
    created_at: "2026-02-10"
  }
];
var SEED_COMMENTS = [
  {
    id: "com-1",
    activity_id: "act-1",
    user_id: "user-coord",
    user_name: "Prof. Fernando Rocha",
    user_role: "COORDENADOR",
    user_avatar: "https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=150&auto=format&fit=crop&q=80",
    content: "Excelente plano de media\xE7\xE3o. Sugiro enfatizar o Momento 2 com materiais concretos para os alunos em ZDP ativa.",
    created_at: "2026-09-22T10:15:00Z"
  },
  {
    id: "com-2",
    activity_id: "act-1",
    user_id: "teacher-1",
    user_name: "Prof. Carlos Drummond",
    user_role: "PROFESSOR",
    user_avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80",
    content: "Apliquei a din\xE2mica em duplas com as cartelas de rimas na Turma 101 e o engajamento dos alunos foi superior a 90%.",
    created_at: "2026-09-23T08:30:00Z"
  }
];
var SEED_CLASSES = [
  {
    id: "class-1",
    name: "Turma 101 - Desbravadores do Saber",
    teacher_id: "teacher-1",
    grade_level: "1\xBA e 2\xBA Ano (Fundamental I)",
    shift: "Matutino",
    academic_year: 2026,
    school_id: "org-1",
    school_name: "Escola Municipal de Tempo Integral Futuro Ativo"
  },
  {
    id: "class-2",
    name: "Turma 201 - Mochileiros da Descoberta",
    teacher_id: "teacher-1",
    grade_level: "3\xBA Ano (Fundamental I)",
    shift: "Matutino",
    academic_year: 2026,
    school_id: "org-1",
    school_name: "Escola Municipal de Tempo Integral Futuro Ativo"
  },
  {
    id: "class-3",
    name: "Turma 301 - Navegadores da Ci\xEAncia",
    teacher_id: "teacher-2",
    grade_level: "4\xBA Ano (Fundamental I)",
    shift: "Vespertino",
    academic_year: 2026,
    school_id: "org-1",
    school_name: "Escola Municipal de Tempo Integral Futuro Ativo"
  },
  {
    id: "class-4",
    name: "Turma 401 - Mergulhadores Matem\xE1ticos",
    teacher_id: "teacher-2",
    grade_level: "5\xBA Ano (Fundamental I)",
    shift: "Integral",
    academic_year: 2026,
    school_id: "org-1",
    school_name: "Escola Municipal de Tempo Integral Futuro Ativo"
  },
  {
    id: "class-5",
    name: "Turma A1 - Exploradores do Amanh\xE3",
    teacher_id: "teacher-1",
    grade_level: "1\xBA Ano (Fundamental I)",
    shift: "Matutino",
    academic_year: 2026,
    school_id: "org-2",
    school_name: "Col\xE9gio Experimental Inova\xE7\xE3o Pedag\xF3gica"
  },
  ...ADDITIONAL_CLASSES
];
var SEED_STUDENTS = [
  {
    id: "std-luiz-arruda",
    name: "Luiz Arruda",
    class_id: "class-1",
    current_level: "Desbravador",
    avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Luiz%20Arruda",
    registration_number: "ATV-2026-1003",
    birth_date: "2017-05-10",
    age: 9,
    last_assessment_score: 85,
    mastered_skills: ["L1", "L2", "MA1"]
  },
  {
    id: "std-1",
    name: "Sofia Mendes",
    class_id: "class-1",
    current_level: "Desbravador",
    avatar: "https://images.unsplash.com/photo-1517841905240-472988babdf9?w=150&auto=format&fit=crop&q=80",
    registration_number: "2026-001",
    birth_date: "2019-04-14",
    age: 7,
    last_assessment_score: 85,
    mastered_skills: ["L1", "L3", "L5", "MA1", "MA2", "H1"]
  },
  {
    id: "std-2",
    name: "Lucas Silva",
    class_id: "class-1",
    current_level: "Desbravador",
    avatar: "https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=150&auto=format&fit=crop&q=80",
    registration_number: "2026-002",
    birth_date: "2018-09-21",
    age: 8,
    last_assessment_score: 80,
    mastered_skills: ["L1", "L3", "MA1", "H1", "H2"]
  },
  {
    id: "std-3",
    name: "Beatriz Ramos",
    class_id: "class-1",
    current_level: "Desbravador",
    avatar: "https://images.unsplash.com/photo-1524504388940-b1c1722653e1?w=150&auto=format&fit=crop&q=80",
    registration_number: "2026-003",
    birth_date: "2019-02-10",
    age: 7,
    last_assessment_score: 90,
    mastered_skills: ["L1", "L2", "L3", "L5", "MA1", "MA2", "MA3", "H6"]
  },
  {
    id: "std-4",
    name: "Gabriel Souza",
    class_id: "class-1",
    current_level: "Mochileiro",
    avatar: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80",
    registration_number: "2026-004",
    birth_date: "2017-11-05",
    age: 9,
    last_assessment_score: 88,
    mastered_skills: ["L1", "L2", "L3", "L5", "L9", "L13", "MA1", "MA2", "MA3", "MA7", "MA9", "H1", "H6"]
  },
  {
    id: "std-5",
    name: "Helena Carvalho",
    class_id: "class-1",
    current_level: "Desbravador",
    avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80",
    registration_number: "2026-005",
    birth_date: "2018-07-30",
    age: 8,
    last_assessment_score: 75,
    mastered_skills: ["L1", "L3", "MA1", "MA2", "H1"]
  },
  {
    id: "std-6",
    name: "Manuela Lima",
    class_id: "class-2",
    current_level: "Mochileiro",
    avatar: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150&auto=format&fit=crop&q=80",
    registration_number: "2026-006",
    birth_date: "2017-05-18",
    age: 9,
    last_assessment_score: 92,
    mastered_skills: ["L1", "L2", "L3", "L5", "L9", "L13", "L38", "MA1", "MA3", "MA9", "MA11", "MA15", "H6", "H7"]
  },
  {
    id: "std-7",
    name: "Enzo Fernandes",
    class_id: "class-2",
    current_level: "Mochileiro",
    avatar: "https://images.unsplash.com/photo-1492562080023-ab3db95bfbce?w=150&auto=format&fit=crop&q=80",
    registration_number: "2026-007",
    birth_date: "2017-08-22",
    age: 9,
    last_assessment_score: 82,
    mastered_skills: ["L1", "L2", "L9", "L13", "MA1", "MA7", "MA9", "MA15", "H1", "H6"]
  },
  {
    id: "std-8",
    name: "J\xFAlia Oliveira",
    class_id: "class-3",
    current_level: "Navegador",
    avatar: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150&auto=format&fit=crop&q=80",
    registration_number: "2026-008",
    birth_date: "2016-03-12",
    age: 10,
    last_assessment_score: 94,
    mastered_skills: ["L1", "L2", "L13", "L38", "L42", "L52", "MA1", "MA9", "MA15", "MA26", "MA34", "H6", "H11"]
  },
  {
    id: "std-9",
    name: "Matheus Costa",
    class_id: "class-4",
    current_level: "Mergulhador",
    avatar: "https://images.unsplash.com/photo-1522075469751-3a6694fb2f61?w=150&auto=format&fit=crop&q=80",
    registration_number: "2026-009",
    birth_date: "2015-10-04",
    age: 11,
    last_assessment_score: 91,
    mastered_skills: ["L1", "L2", "L38", "L52", "L62", "L66", "MA15", "MA26", "MA34", "MA44", "H11", "H14"]
  },
  {
    id: "std-10",
    name: "Larissa Santos",
    class_id: "class-4",
    current_level: "Alpinista",
    avatar: "https://images.unsplash.com/photo-1517841905240-472988babdf9?w=150&auto=format&fit=crop&q=80",
    registration_number: "2026-010",
    birth_date: "2014-06-25",
    age: 12,
    last_assessment_score: 95,
    mastered_skills: ["L38", "L52", "L66", "L76", "L86", "MA34", "MA44", "MA53", "E55", "H14", "H16"]
  },
  ...ADDITIONAL_STUDENTS
];
var SEED_ACTIVITIES = [
  // 1. CARGA INICIAL OBRIGATÓRIA 1: Habilidade L2 (Nível Desbravador)
  {
    id: "act-l2-minhas-rimas",
    skill_code: "L2",
    target_skill_code: "L2",
    skill_name: "Discrimina\xE7\xE3o de Rimas Finais",
    description: "Discrimina sons semelhantes no final da palavra (rimas como: p\xE3o - ch\xE3o e fim - sim).",
    activity_name: "Minhas rimas",
    title: "Minhas rimas",
    track: "Leitura",
    required_level: "Desbravador",
    duration_minutes: 50,
    age_group: "6 a 8 anos",
    suggested_group_size: "Duplas ou pequenos grupos de 4 alunos",
    materials: ["Impress\xE3o do PDF de jogo da mem\xF3ria", "Cartelas ilustradas com pares de rimas", "Tesoura sem ponta", "Envelope organizador"],
    character_mascot: "Guima",
    full_guide: {
      preparation: "Imprimir e recortar as cartelas do jogo da mem\xF3ria com anteced\xEAncia. Organizar a sala em duplas de modo que alunos em diferentes est\xE1gios de percep\xE7\xE3o fonol\xF3gica trabalhem juntos.",
      first_moment: 'Roda de conversa inicial e sensibiliza\xE7\xE3o sonora: O educador entoa uma parlenda cl\xE1ssica (ex.: "Hoje \xE9 domingo, pede cachimbo, o cachimbo \xE9 de ouro, bate no touro..."). Pergunta \xE0s crian\xE7as quais palavras terminam com sons parecidos e escreve no quadro com cores contrastantes.',
      second_moment: 'Din\xE2mica das Cartas Misteriosas: As duplas recebem as cartas viradas para baixo. A cada rodada, o aluno desvira duas cartas, pronuncia em voz alta os nomes dos objetos (ex.: "M\xC3O" e "AVI\xC3O") e bate palmas caso perceba a termina\xE7\xE3o id\xEAntica.',
      review: "Sistematiza\xE7\xE3o e registro no painel da turma: Cada dupla escolhe seu par de rimas favorito e compartilha em voz alta para os colegas. O professor valida os acertos e registra no portf\xF3lio digital."
    },
    differentiation: {
      support: 'Para alunos que ainda n\xE3o discriminam a termina\xE7\xE3o fonol\xF3gica, o educador alonga o som final com entona\xE7\xE3o enf\xE1tica ("p\xE3\xE3\xE3ooo... ch\xE3\xE3\xE3ooo") e utiliza suporte visual direto das imagens.',
      challenge: "Para alunos que j\xE1 dominam com facilidade, propor que criem oralmente uma terceira palavra que rime com o par encontrado antes de recolher a carta."
    }
  },
  // 2. CARGA INICIAL OBRIGATÓRIA 2: Habilidade MA15 (Nível Mochileiro)
  {
    id: "act-ma15-descobrindo-diferencas",
    skill_code: "MA15",
    target_skill_code: "MA15",
    skill_name: "Fatos B\xE1sicos da Subtra\xE7\xE3o",
    description: "Utiliza os fatos b\xE1sicos da subtra\xE7\xE3o (conceito da subtra\xE7\xE3o).",
    activity_name: "Descobrindo diferen\xE7as",
    title: "Descobrindo diferen\xE7as",
    track: "Matem\xE1tica",
    required_level: "Mochileiro",
    duration_minutes: 35,
    age_group: "8 a 9 anos",
    suggested_group_size: "Grupos de 3 a 4 alunos",
    materials: ["Saco de feij\xE3o", "Envelopes numerados", "Papel sulfite", "L\xE1pis grafite"],
    character_mascot: "Cl\xE9o",
    full_guide: {
      preparation: "Separar saquinhos com gr\xE3os de feij\xE3o (exatamente 20 gr\xE3os por grupo) e envelopes com cartelas de desafios matem\xE1ticos previamente preparadas.",
      first_moment: "Sensibiliza\xE7\xE3o com narrativa l\xFAdica: O professor apresenta o mascote Cl\xE9o que tinha 12 sementes em sua fazenda e precisou plantar 5. Quantas sementes restaram para guardar no celeiro? Discuss\xE3o em grupo sobre a opera\xE7\xE3o realizada.",
      second_moment: "Laborat\xF3rio Concreto: Os alunos manipulam os gr\xE3os de feij\xE3o concretamente sobre a mesa para calcular as subtra\xE7\xF5es dos envelopes. Eles registram tanto o desenho dos feij\xF5es quanto a senten\xE7a matem\xE1tica formal (ex.: 15 - 7 = 8) na folha sulfite.",
      review: "Fechamento e verifica\xE7\xE3o: Cada grupo apresenta uma estrat\xE9gia de contagem regressiva ou c\xE1lculo mental encontrada durante a din\xE2mica."
    },
    differentiation: {
      support: "Utilizar a reta num\xE9rica f\xEDsica ou desenhada na mesa para fazer o movimento de saltos para tr\xE1s a cada elemento subtra\xEDdo.",
      challenge: 'Apresentar problemas que envolvam a ideia comparativa ("Quantos feij\xF5es o grupo A tem a mais que o grupo B?").'
    }
  },
  // 3. CARGA INICIAL OBRIGATÓRIA 3: Habilidade H6 (Habilidades para a Vida)
  {
    id: "act-h6-manual-do-coracao",
    skill_code: "H6",
    target_skill_code: "H6",
    skill_name: "Reconhecimento e Nomea\xE7\xE3o de Emo\xE7\xF5es",
    description: "Consegue reconhecer e nomear emo\xE7\xF5es que sente.",
    activity_name: "Manual do cora\xE7\xE3o",
    title: "Manual do cora\xE7\xE3o",
    track: "Habilidades para a Vida",
    required_level: "Desbravador",
    duration_minutes: 35,
    age_group: "6 a 9 anos",
    suggested_group_size: "Individual com partilha em grande roda",
    materials: ["Atividade impressa com silhueta do cora\xE7\xE3o", "L\xE1pis de cor", "Canetinha hidrocor"],
    character_mascot: "Garu",
    full_guide: {
      preparation: "Imprimir a folha com a silhueta grande de um cora\xE7\xE3o dividido em se\xE7\xF5es livres e disponibilizar canetinhas coloridas nas mesas.",
      first_moment: 'Acolhimento afetivo: Roda de conversa inicial com o term\xF4metro das emo\xE7\xF5es. O educador pergunta: "Onde voc\xEA sente a alegria no corpo? E o medo? Como o cora\xE7\xE3o reage quando estamos bravos?"',
      second_moment: "Ateli\xEA do Cora\xE7\xE3o: Cada crian\xE7a preenche sua folha atribuindo cores para cada emo\xE7\xE3o que sentiu na semana (ex.: amarelo para alegria, azul para calma, vermelho para raiva). Em seguida, escrevem ou desenham pequenas situa\xE7\xF5es que despertaram cada uma.",
      review: "Roda da Empatia: Quem desejar compartilha seu mapa de cores com os colegas. O educador refor\xE7a que todas as emo\xE7\xF5es s\xE3o leg\xEDtimas e que saber nome\xE1-las \xE9 o primeiro passo para o autocuidado."
    },
    differentiation: {
      support: "Apoiar crian\xE7as que t\xEAm dificuldade verbal com cart\xF5es visuais dos personagens do term\xF4metro de sentimentos para apontar.",
      challenge: "Pedir que o estudante descreva uma estrat\xE9gia positiva de autorregula\xE7\xE3o que ele utiliza quando sente raiva ou frustra\xE7\xE3o."
    }
  },
  // 4. ATIVIDADES ADICIONAIS EXPANSIVAS DA MATRIZ
  {
    id: "act-l1-cacadores-de-sons",
    skill_code: "L1",
    target_skill_code: "L1",
    skill_name: "Discrimina\xE7\xE3o Fonol\xF3gica Inicial",
    description: "Discrimina sons das letras no in\xEDcio de uma s\xEDlaba.",
    activity_name: "Ca\xE7adores de sons iniciais",
    title: "Ca\xE7adores de sons iniciais",
    track: "Leitura",
    required_level: "Desbravador",
    duration_minutes: 40,
    age_group: "6 a 7 anos",
    suggested_group_size: "Grupos de 4 alunos",
    materials: ["Caixa surpresa", "Objetos do cotidiano (bola, boneca, pato, tampa, dado)", "Fichas ilustradas"],
    character_mascot: "Guima",
    full_guide: {
      preparation: "Colocar dentro da caixa surpresa objetos cujos nomes comecem com sons contrastantes (ex.: /b/, /p/, /t/, /d/).",
      first_moment: "O educador retira um objeto misterioso e emite apenas o som inicial da palavra, solicitando que as crian\xE7as adivinhem o nome.",
      second_moment: "As crian\xE7as se dividem em grupos para ca\xE7ar na sala outros objetos que comecem com o mesmo som da ficha atribu\xEDda ao grupo.",
      review: "Apresenta\xE7\xE3o no tapete e valida\xE7\xE3o fonol\xF3gica coletiva."
    },
    differentiation: {
      support: "Focar em sons consonantais cont\xEDnuos e f\xE1ceis de prolongar (/m/, /s/, /f/, /v/).",
      challenge: "Trabalhar com contrastes m\xEDnimos de sonoridade (/p/ e /b/, /t/ e /d/)."
    }
  },
  {
    id: "act-ma9-estacao-da-soma",
    skill_code: "MA9",
    target_skill_code: "MA9",
    skill_name: "Fatos B\xE1sicos da Adi\xE7\xE3o Concreta",
    description: "Utiliza fatos b\xE1sicos da adi\xE7\xE3o com suporte de material manipul\xE1vel.",
    activity_name: "Esta\xE7\xE3o da soma divertida",
    title: "Esta\xE7\xE3o da soma divertida",
    track: "Matem\xE1tica",
    required_level: "Desbravador",
    duration_minutes: 45,
    age_group: "6 a 8 anos",
    suggested_group_size: "Duplas colaborativas",
    materials: ["Tampinhas de garrafa coloridas", "Dado num\xE9rico de 1 a 6", "Cartelas de bingo de adi\xE7\xE3o"],
    character_mascot: "Cl\xE9o",
    full_guide: {
      preparation: "Organizar potes com 30 tampinhas por mesa e dados num\xE9ricos.",
      first_moment: "O educador lan\xE7a dois dados grandes na frente da sala e convida um aluno a somar as quantidades com as tampinhas.",
      second_moment: "Em duplas, os alunos rolam seus dados, agrupam as tampinhas correspondentes e marcam o total na cartela.",
      review: "Reflex\xE3o sobre as diferentes maneiras de compor um mesmo n\xFAmero (ex.: 3+3=6 e 4+2=6)."
    },
    differentiation: {
      support: "Usar dados com pontinhos em vez de algarismos num\xE9ricos para possibilitar contagem um a um.",
      challenge: 'Incentivar o c\xE1lculo mental a partir do maior n\xFAmero (ex.: "Guarde 5 na cabe\xE7a e conte mais 3 nos dedos").'
    }
  },
  {
    id: "act-l38-fabrica-de-silabas",
    skill_code: "L38",
    target_skill_code: "L38",
    skill_name: "Classifica\xE7\xE3o Sil\xE1bica",
    description: "Identifica o n\xFAmero de s\xEDlabas das palavras classificando-as.",
    activity_name: "F\xE1brica de s\xEDlabas e palmas",
    title: "F\xE1brica de s\xEDlabas e palmas",
    track: "Leitura",
    required_level: "Mochileiro",
    duration_minutes: 45,
    age_group: "8 a 9 anos",
    suggested_group_size: "Trio de alunos",
    materials: ["Cart\xF5es com palavras escritas", "Caixas organizadoras rotuladas (1, 2, 3, 4+ s\xEDlabas)"],
    character_mascot: "Guima",
    full_guide: {
      preparation: "Distribuir fichas com voc\xE1bulos variados e colocar as 4 caixas no centro da sala.",
      first_moment: "Din\xE2mica do eco: O educador fala uma palavra e todos batem palmas para cada emiss\xE3o sonora da voz.",
      second_moment: "Os trios leem os cart\xF5es e organizam as palavras nas caixas correspondentes (monoss\xEDlabas a poliss\xEDlabas).",
      review: "Confer\xEAncia em grupo com leitura e justifica\xE7\xE3o sil\xE1bica."
    },
    differentiation: {
      support: "Auxiliar na segmenta\xE7\xE3o r\xEDtmica tocando palmas com as m\xE3os da crian\xE7a.",
      challenge: "Pedir que o estudante identifique e destaque a s\xEDlaba t\xF4nica da palavra classificada."
    }
  },
  {
    id: "act-ma26-batalha-da-tabuada",
    skill_code: "MA26",
    target_skill_code: "MA26",
    skill_name: "Fatos B\xE1sicos da Multiplica\xE7\xE3o",
    description: "Utiliza os fatos b\xE1sicos da multiplica\xE7\xE3o construindo as rela\xE7\xF5es da tabuada.",
    activity_name: "Batalha da tabuada retangular",
    title: "Batalha da tabuada retangular",
    track: "Matem\xE1tica",
    required_level: "Mochileiro",
    duration_minutes: 40,
    age_group: "8 a 10 anos",
    suggested_group_size: "Duplas",
    materials: ["Folha quadriculada de 1cm", "Dois dados de 1 a 6", "L\xE1pis de cor de cores diferentes"],
    character_mascot: "Cl\xE9o",
    full_guide: {
      preparation: "Entregar a cada dupla uma folha quadriculada grande e 2 dados.",
      first_moment: "Explicar que a multiplica\xE7\xE3o representa uma malha retangular (ex.: 3 x 4 s\xE3o 3 linhas com 4 quadradinhos).",
      second_moment: "A cada rodada o aluno joga os dados, desenha o ret\xE2ngulo correspondente na folha com sua cor e anota a \xE1rea.",
      review: "Quem ocupou mais espa\xE7o no territ\xF3rio? Discuss\xE3o sobre a propriedade comutativa (3x4 = 4x3)."
    },
    differentiation: {
      support: "Trabalhar inicialmente apenas com multiplica\xE7\xF5es por 2 e por 5.",
      challenge: "Adicionar dados com n\xFAmeros at\xE9 10 para multiplica\xE7\xE3o de fatores maiores."
    }
  }
];
var SEED_ASSESSMENTS = [
  {
    id: "mapa-101",
    title: "MAPA Diagn\xF3stico Ciclo 1 \u2022 Consci\xEAncia Fonol\xF3gica e N\xFAmeros",
    class_id: "class-1",
    teacher_id: "teacher-1",
    target_type: "class",
    target_ids: ["std-1", "std-2", "std-3", "std-4", "std-5"],
    track: "Leitura",
    skill_codes: ["L1", "L2", "L3", "L5"],
    status: "Aplicado",
    scheduled_date: "2026-03-10",
    applied_at: "2026-03-12 10:30:00",
    notes: "Avalia\xE7\xE3o inicial de leitura para mapear as compet\xEAncias de entrada."
  },
  {
    id: "mapa-102",
    title: "MAPA Adaptativo de Subtra\xE7\xE3o e Resolu\xE7\xE3o de Problemas",
    class_id: "class-1",
    teacher_id: "teacher-1",
    target_type: "group",
    target_ids: ["std-1", "std-3", "std-4"],
    track: "Matem\xE1tica",
    skill_codes: ["MA9", "MA15"],
    status: "Agendado",
    scheduled_date: "2026-03-25",
    notes: "Sondagem formativa em pequenos grupos para consolida\xE7\xE3o da ZDP."
  },
  {
    id: "mapa-103",
    title: "MAPA Interven\xE7\xE3o \u2022 Rimas e Alitera\xE7\xE3o",
    class_id: "class-1",
    teacher_id: "teacher-1",
    target_type: "student",
    target_ids: ["std-2"],
    track: "Leitura",
    skill_codes: ["L2"],
    status: "Agendado",
    scheduled_date: "2026-03-28",
    notes: "Atendimento individualizado para o estudante Lucas Silva."
  }
];
var SEED_RESULTS = [
  {
    id: "res-1",
    assessment_id: "mapa-101",
    student_id: "std-1",
    score: 85,
    mastered_skills: ["L1", "L3", "L5"],
    previous_level: "Desbravador",
    new_recommended_level: "Desbravador",
    teacher_notes: "Sofia demonstrou excelente discrimina\xE7\xE3o de vogais e letras do alfabeto. O pr\xF3ximo passo da ZDP \xE9 a consolida\xE7\xE3o de rimas (L2).",
    evaluation_date: "2026-03-12"
  },
  {
    id: "res-2",
    assessment_id: "mapa-101",
    student_id: "std-3",
    score: 95,
    mastered_skills: ["L1", "L2", "L3", "L5"],
    previous_level: "Desbravador",
    new_recommended_level: "Desbravador",
    teacher_notes: "Beatriz conquistou a habilidade L2 com dom\xEDnio de pares de rimas. J\xE1 pode avan\xE7ar para a leitura de s\xEDlabas can\xF4nicas.",
    evaluation_date: "2026-03-12"
  },
  {
    id: "res-3",
    assessment_id: "mapa-101",
    student_id: "std-4",
    score: 92,
    mastered_skills: ["L1", "L2", "L3", "L5", "L9", "L13"],
    previous_level: "Desbravador",
    new_recommended_level: "Mochileiro",
    teacher_notes: "Evolu\xE7\xE3o consistente na ZDP. Gabriel superou os desafios iniciais e avan\xE7ou oficialmente para o n\xEDvel Mochileiro.",
    evaluation_date: "2026-03-12"
  }
];
var SEED_ATTENDANCE = [
  {
    id: "att-1",
    class_id: "class-1",
    date: "2026-03-20",
    present_student_ids: ["std-1", "std-2", "std-3", "std-4", "std-5"],
    notes: "Presen\xE7a total da turma na oficina de leitura.",
    recorded_by: "teacher-1"
  },
  {
    id: "att-2",
    class_id: "class-1",
    date: "2026-03-21",
    present_student_ids: ["std-1", "std-3", "std-4", "std-5"],
    notes: "Lucas ausente por motivo de sa\xFAde familiar.",
    recorded_by: "teacher-1"
  },
  {
    id: "att-3",
    class_id: "class-1",
    date: "2026-03-22",
    present_student_ids: ["std-1", "std-2", "std-3", "std-4"],
    notes: "Helena ausente com justificativa m\xE9dica.",
    recorded_by: "teacher-1"
  }
];
var SEED_PORTFOLIO = [
  {
    id: "port-1",
    student_id: "std-1",
    title: "Produ\xE7\xE3o das Cartas de Rimas no Ateli\xEA",
    description: 'Sofia desenhou e escreveu pares de palavras que rimam: "C\xC3O" e "BAL\xC3O", "M\xC3O" e "LIM\xC3O".',
    pedagogical_opinion: "A estudante demonstrou autonomia crescente na percep\xE7\xE3o dos sons finais, associando o grafema ao fonema correspondente com entusiasmo.",
    media_url: "https://images.unsplash.com/photo-1509062522246-3755977927d7?w=700&auto=format&fit=crop&q=80",
    media_type: "image",
    date: "2026-03-15",
    tags: ["L2", "Rimas", "Trabalho em Dupla", "Produ\xE7\xE3o Gr\xE1fica"]
  },
  {
    id: "port-2",
    student_id: "std-3",
    title: "Constru\xE7\xE3o da Reta Num\xE9rica com Tampinhas",
    description: "Beatriz organizou as tampinhas coloridas de 1 a 20 e realizou somas concretas com seu par.",
    pedagogical_opinion: "Excelente racioc\xEDnio l\xF3gico e coopera\xE7\xE3o m\xFAtua. Orientou o colega que estava com d\xFAvida na passagem da dezena.",
    media_url: "https://images.unsplash.com/photo-1503676260728-1c00da094a0b?w=700&auto=format&fit=crop&q=80",
    media_type: "image",
    date: "2026-03-18",
    tags: ["MA3", "MA9", "Matem\xE1tica Concreta", "Coopera\xE7\xE3o"]
  },
  {
    id: "port-3",
    student_id: "std-4",
    title: "Painel das Emo\xE7\xF5es no Manual do Cora\xE7\xE3o",
    description: "Gabriel preencheu seu mapa de sentimentos associando cores e relatando epis\xF3dios de tranquilidade e foco.",
    pedagogical_opinion: "Grande maturidade no reconhecimento de emo\xE7\xF5es e autorregula\xE7\xE3o durante as atividades em pequenos grupos.",
    media_url: "https://images.unsplash.com/photo-1497633762265-9d179a990aa6?w=700&auto=format&fit=crop&q=80",
    media_type: "image",
    date: "2026-03-19",
    tags: ["H6", "Socioemocional", "Autoconhecimento"]
  }
];
var SEED_LESSON_PLANS = [
  {
    id: "plan-1",
    title: "Oficina de Flu\xEAncia e Rimas Coletivas com Guima",
    class_id: "class-1",
    class_name: "Turma 2\xBA Ano A - Alfabetiza\xE7\xE3o",
    teacher_id: "teacher-1",
    teacher_name: "Prof\xAA. Beatriz Lima",
    date: "2026-09-29",
    week_range: "Semana 39 (28/09 a 02/10/2026)",
    target_student_ids: ["std-1", "std-2", "std-3"],
    target_student_names: ["Lucas Silva", "Ana Souza", "Pedro Santos"],
    primary_track: "Leitura",
    target_skills: ["L2", "H1"],
    total_duration_minutes: 80,
    moments: {
      moment1: {
        moment: 1,
        moment_name: "Momento 1: Prepara\xE7\xE3o do Ambiente e Materiais",
        activity_name: "Organiza\xE7\xE3o das Ilhas de Leitura e Fichas Fonol\xF3gicas",
        duration_minutes: 10,
        materials: ["Mesas em ilhas de 4", "Cart\xF5es de rimas coloridos", "L\xE1pis e papel"],
        description: "Organiza\xE7\xE3o do espa\xE7o pedag\xF3gico em ilhas colaborativas de 4 estudantes. Distribui\xE7\xE3o pr\xE9via dos cart\xF5es de rimas com ilustra\xE7\xF5es para manipula\xE7\xE3o imediata.",
        step_by_step: [
          "Organizar o espa\xE7o em c\xEDrculo e ilhas.",
          "Colocar os envelopes com fichas ilustradas no centro de cada mesa.",
          "Escrever o tema do dia no quadro com a ilustra\xE7\xE3o do mascote Guima."
        ]
      },
      moment2: {
        moment: 2,
        moment_name: "Momento 2: Acolhimento e Engajamento",
        activity_name: "Roda de Acolhida: Escuta Ativa e Sentimentos de Aprendiz (H1)",
        skill_code: "H1",
        skill_name: "Express\xE3o de Emo\xE7\xF5es e Escuta Emp\xE1tica",
        track: "Habilidades para a Vida",
        duration_minutes: 15,
        materials: ["Term\xF4metro das emo\xE7\xF5es", "Mascote Guima de pel\xFAcia"],
        description: "Momento 2 dedicado ao acolhimento e desenvolvimento socioemocional (Habilidades para a Vida). Cada crian\xE7a compartilha como chega \xE0 aula e participa do enigma disparador de rimas trazido por Guima.",
        step_by_step: [
          "Passar o mascote Guima na roda para que cada aluno fale seu sentimento.",
          "Lan\xE7ar a parlenda cantada como desafio disparador.",
          "Conectar a curiosidade dos alunos com as palavras que rimam."
        ]
      },
      moment3: {
        moment: 3,
        moment_name: "Momento 3: Laborat\xF3rio Pr\xE1tico & Concreto",
        activity_name: "Laborat\xF3rio das Rimas: Ca\xE7a ao Par Sonoro e Ditado Ilustrado (L2)",
        skill_code: "L2",
        skill_name: "Identifica\xE7\xE3o de Rimas e Alitera\xE7\xF5es",
        track: "Leitura",
        duration_minutes: 40,
        materials: ["Cartelas de mem\xF3ria fonol\xF3gica", "Material manipulativo", "Quadro magn\xE9tico"],
        description: "Trabalho focal pr\xE1tico em duplas de ZDP heterog\xEAnea. Os estudantes manipulam as cartelas sonoras, identificando palavras que terminam com o mesmo som e compondo novos versos.",
        scaffolding: "Fornecer pistas visuais com destaque em cores nas termina\xE7\xF5es das palavras e media\xE7\xE3o docente assistida.",
        challenge: "Desafiar a dupla a compor uma estrofe in\xE9dita de 4 versos rimados para apresentar \xE0 turma.",
        step_by_step: [
          "Distribuir as cartelas de mem\xF3ria fonol\xF3gica em pares.",
          "Mediar duplas formadas estrategicamente por ZDP (um aluno mais fluente com outro em consolida\xE7\xE3o).",
          "Acompanhar a leitura em voz alta e a justificativa das rimas.",
          "Registrar avan\xE7os nas fichas formativas."
        ]
      },
      moment4: {
        moment: 4,
        moment_name: "Momento 4: Revis\xE3o e Sistematiza\xE7\xE3o Coletiva",
        activity_name: "Mural das Rimas Vencedoras e Registro no Portf\xF3lio Aut\xEAntico",
        duration_minutes: 15,
        materials: ["Mural de papel pardo", "Post-its coloridos", "C\xE2mera/tablet para registro"],
        description: "Socializa\xE7\xE3o coletiva das duplas no mural da sala. O professor sistematiza a regra das rimas no quadro e orienta o registro fotogr\xE1fico dos trabalhos para compor o portf\xF3lio aut\xEAntico.",
        step_by_step: [
          "Cada dupla cola seu par rimado preferido no mural.",
          "S\xEDntese dial\xF3gica orientada pelo professor.",
          "Fotografia do trabalho coletivo para arquivamento no portf\xF3lio formativo."
        ]
      }
    },
    general_notes: "Plano com total de 80 minutos, plenamente dentro do limite regulamentar de 90 minutos (01:30h).",
    created_at: (/* @__PURE__ */ new Date()).toISOString()
  },
  {
    id: "plan-2",
    title: "Laborat\xF3rio de Problemas: Adi\xE7\xE3o e Subtra\xE7\xE3o no Mercadinho Ativo",
    class_id: "class-1",
    class_name: "Turma 2\xBA Ano A - Alfabetiza\xE7\xE3o",
    teacher_id: "teacher-1",
    teacher_name: "Prof\xAA. Beatriz Lima",
    date: "2026-10-01",
    week_range: "Semana 39 (28/09 a 02/10/2026)",
    target_student_ids: ["std-1", "std-4", "std-5"],
    target_student_names: ["Lucas Silva", "Mariana Oliveira", "Gabriel Costa"],
    primary_track: "Matem\xE1tica",
    target_skills: ["MA2", "H6"],
    total_duration_minutes: 85,
    moments: {
      moment1: {
        moment: 1,
        moment_name: "Momento 1: Prepara\xE7\xE3o do Ambiente e Materiais",
        activity_name: "Montagem das Esta\xE7\xF5es de Compra e C\xE9dulas L\xFAdicas",
        duration_minutes: 10,
        materials: ["Embalagens recicladas higienizadas", "Dinheirinho l\xFAdico", "Tabelas de pre\xE7os"],
        description: "Organiza\xE7\xE3o do espa\xE7o escolar em 3 esta\xE7\xF5es de mercadinho colaborativo com produtos etiquetados com valores monet\xE1rios inteiros at\xE9 20 reais. Distribui\xE7\xE3o pr\xE9via das c\xE9dulas l\xFAdicas, bloquinhos de notas fiscais e alinhamento do ambiente para circula\xE7\xE3o din\xE2mica dos alunos.",
        step_by_step: [
          "Organizar 3 bancadas tem\xE1ticas na sala de aula: Hortifr\xFAti, Mercearia e Padaria.",
          "Distribuir as embalagens etiquetadas com pre\xE7os inteiros vis\xEDveis e afixar a tabela geral de valores no quadro.",
          "Entregar kits com c\xE9dulas pedag\xF3gicas (R$ 1, R$ 2, R$ 5, R$ 10 e R$ 20) para cada dupla de estudantes.",
          "Apresentar as regras de conviv\xEAncia, cuidado com os materiais l\xFAdicos e o objetivo da simula\xE7\xE3o."
        ]
      },
      moment2: {
        moment: 2,
        moment_name: "Momento 2: Acolhimento e Engajamento (Habilidades para a Vida)",
        activity_name: "Hist\xF3ria Problematizadora: O Troco Esquecido no Mercadinho do Bairro (H6)",
        skill_code: "H6",
        skill_name: "Colabora\xE7\xE3o e Resolu\xE7\xE3o Construtiva de Problemas",
        track: "Habilidades para a Vida",
        duration_minutes: 15,
        materials: ["Fantoche ou cartaz da hist\xF3ria", "Moedas gigantes ilustradas", "Painel dial\xF3gico"],
        description: "Acolhida problematizadora: conto narrado com o mascote sobre solidariedade, honestidade e coopera\xE7\xE3o ao devolver um troco recebido a mais. Os alunos refletem sobre a tomada de decis\xE3o \xE9tica, escuta emp\xE1tica e s\xE3o desafiados a calcular trocos e valores justos na pr\xE1tica.",
        step_by_step: [
          "Reunir os estudantes em semic\xEDrculo com a media\xE7\xE3o afetuosa do mascote Guima.",
          "Narrar a breve hist\xF3ria do personagem que recebeu troco a mais e escolheu avisar a atendente.",
          'Promover a reflex\xE3o guiada: "Como voc\xEA se sentiria se estivesse no lugar do vendedor ou do cliente?"',
          "Conectar a atitude \xE9tica de coopera\xE7\xE3o com as opera\xE7\xF5es matem\xE1ticas necess\xE1rias para o com\xE9rcio justo."
        ]
      },
      moment3: {
        moment: 3,
        moment_name: "Momento 3: Laborat\xF3rio Pr\xE1tico & Concreto (ZDP)",
        activity_name: "Esta\xE7\xF5es de Compra, Venda e C\xE1lculo Mental com Material Dourado (MA2)",
        skill_code: "MA2",
        skill_name: "Adi\xE7\xE3o e Subtra\xE7\xE3o com Significados B\xE1sicos",
        track: "Matem\xE1tica",
        duration_minutes: 45,
        materials: ["Material Dourado (barras e cubinhos)", "Fichas de registro de compra e venda", "Calculadoras simples para confer\xEAncia formativa"],
        description: "Os estudantes revezam nos pap\xE9is de caixas e clientes em duplas organizadas com ZDP heterog\xEAnea. Utilizam pe\xE7as do material dourado para representar concretamente somas de produtos e o c\xE1lculo de troco atrav\xE9s da subtra\xE7\xE3o, com media\xE7\xE3o ativa do professor para garantir a compreens\xE3o s\xF3lida do sistema de numera\xE7\xE3o decimal.",
        scaffolding: "Uso obrigat\xF3rio de barras de dezenas e cubinhos de unidades do material dourado para apoiar a contagem t\xE1til e evitar abstra\xE7\xE3o precoce, acompanhado de perguntas norteadoras do professor.",
        challenge: "Calcular compras compostas por 3 itens com c\xE9dulas de 50 reais e verificar o troco mentalmente sem aux\xEDlio da calculadora.",
        step_by_step: [
          "Formar as duplas de ZDP: um aluno com maior dom\xEDnio do c\xE1lculo mental junto a um colega em fase de consolida\xE7\xE3o.",
          "Rodada 1 (20 min): O cliente escolhe 2 produtos, calcula o valor total usando o material dourado e entrega o pagamento.",
          "O caixa confere as pe\xE7as, efetua a subtra\xE7\xE3o para calcular o troco e registra na ficha de confer\xEAncia.",
          "Rodada 2 (20 min): Invers\xE3o de pap\xE9is com novos desafios de compras de 3 itens.",
          'Media\xE7\xE3o docente cont\xEDnua, fazendo perguntas de metacogni\xE7\xE3o ("Como voc\xEA pensou para encontrar esse valor?").'
        ]
      },
      moment4: {
        moment: 4,
        moment_name: "Momento 4: Revis\xE3o, Sistematiza\xE7\xE3o e Registro",
        activity_name: "Auditoria Coletiva dos Caixas e Fechamento Conceitual",
        duration_minutes: 15,
        materials: ["Quadro branco", "Notas de fechamento", "C\xE2mera/tablet para portf\xF3lio aut\xEAntico"],
        description: "Discuss\xE3o coletiva sobre as diferentes estrat\xE9gias de c\xE1lculo mental observadas (decomposi\xE7\xE3o num\xE9rica, contagem ascendente e uso do material dourado). Registro no quadro dos algoritmos descobertos pelas crian\xE7as e autoavalia\xE7\xE3o formativa no Di\xE1rio de Bordo.",
        step_by_step: [
          "Convidar duas duplas para demonstrarem no quadro como calcularam seus trocos usando diferentes caminhos.",
          "Sistematizar no quadro as estrat\xE9gias mais eficientes de c\xE1lculo mental.",
          'Orientar o preenchimento da autoavalia\xE7\xE3o no Di\xE1rio de Bordo: "O que aprendi hoje sobre somar e subtrair?".',
          "Fotografar as fichas preenchidas para inser\xE7\xE3o no portf\xF3lio digital formativo da turma."
        ]
      }
    },
    general_notes: "Dura\xE7\xE3o total de 85 minutos (respeitando o teto de 90 minutos). Alinhado ao ODS 4.",
    created_at: (/* @__PURE__ */ new Date()).toISOString()
  },
  {
    id: "plan-3",
    title: "Oficina de Cria\xE7\xE3o Autoral: Contos e Aventuras com Guima",
    class_id: "class-1",
    class_name: "Turma 2\xBA Ano A - Alfabetiza\xE7\xE3o",
    teacher_id: "teacher-1",
    teacher_name: "Prof\xAA. Beatriz Lima",
    date: "2026-10-14",
    week_range: "Semana 42 (12/10 a 16/10/2026)",
    target_student_ids: ["std-1", "std-2", "std-3", "std-5"],
    target_student_names: ["Lucas Silva", "Ana Souza", "Pedro Santos", "Gabriel Costa"],
    primary_track: "Reda\xE7\xE3o",
    target_skills: ["E1", "H1"],
    total_duration_minutes: 80,
    moments: {
      moment1: {
        moment: 1,
        moment_name: "Momento 1: Prepara\xE7\xE3o do Ambiente e Materiais",
        activity_name: "Ateli\xEA dos Escritores e Fichas de Personagens",
        duration_minutes: 10,
        materials: ["Papel pardo", "Marcadores coloridos", "Fichas de in\xEDcio de hist\xF3ria", "Pranchetas ilustradas"],
        description: "Organiza\xE7\xE3o do espa\xE7o pedag\xF3gico em ilhas de cria\xE7\xE3o liter\xE1ria (Ateli\xEA dos Escritores), com distribui\xE7\xE3o pr\xE9via de pranchetas, marcadores coloridos, fichas ilustradas com personagens do universo Guima e fichas com ganchos disparadores de hist\xF3rias.",
        step_by_step: [
          "Organizar as mesas em ilhas colaborativas de 4 estudantes, simulando bancadas de uma reda\xE7\xE3o editorial infantil.",
          "Dispor sobre as mesas os envelopes com fichas visuais de cen\xE1rios, personagens e dilemas narrativos.",
          "Apresentar a proposta da oficina e as metas pedag\xF3gicas de escrita autoral do dia."
        ]
      },
      moment2: {
        moment: 2,
        moment_name: "Momento 2: Acolhimento e Engajamento (Habilidades para a Vida)",
        activity_name: "Roda das Hist\xF3rias Coletivas e Inspira\xE7\xE3o do Dia (H1)",
        skill_code: "H1",
        skill_name: "Express\xE3o de Emo\xE7\xF5es e Escuta Emp\xE1tica",
        track: "Habilidades para a Vida",
        duration_minutes: 15,
        materials: ["Mascote Guima de pel\xFAcia", "Mala dos Enigmas", "Cart\xF5es de sentimentos"],
        description: 'Momento de acolhimento focado em escuta ativa e regula\xE7\xE3o emocional (Habilidades para a Vida). Abertura festiva da "Mala dos Enigmas" de Guima, convidando os estudantes a expressarem sentimentos e constru\xEDrem verbalmente um in\xEDcio compartilhado para a aventura.',
        step_by_step: [
          "Abrir a Mala dos Enigmas de Guima e retirar um objeto misterioso como elemento disparador da narrativa.",
          "Realizar a roda de hip\xF3teses: cada crian\xE7a contribui com uma frase para a introdu\xE7\xE3o coletiva.",
          "Sistematizar a escuta respeitosa: valorizar cada contribui\xE7\xE3o sem julgamentos pr\xE9vios."
        ]
      },
      moment3: {
        moment: 3,
        moment_name: "Momento 3: Laborat\xF3rio Pr\xE1tico & Concreto (ZDP)",
        activity_name: "Laborat\xF3rio de Reda\xE7\xE3o: Produ\xE7\xE3o em Duplas Heterog\xEAneas (E1)",
        skill_code: "E1",
        skill_name: "Produ\xE7\xE3o Textual com Coer\xEAncia Narrativa",
        track: "Reda\xE7\xE3o",
        duration_minutes: 40,
        materials: ["Folhas pautadas ilustradas", "Guia de pontua\xE7\xE3o e conectivos", "L\xE1pis grafite e borrachas"],
        description: "Laborat\xF3rio focal pr\xE1tico de escrita em duplas de ZDP heterog\xEAnea. Os estudantes exercitam a estrutura narrativa cl\xE1ssica (introdu\xE7\xE3o, complica\xE7\xE3o, cl\xEDmax e desfecho), negociando ideias, praticando a pontua\xE7\xE3o expressiva e a coes\xE3o textual sob media\xE7\xE3o ativa do professor.",
        scaffolding: 'Fornecer cart\xF5es guia com bancos de palavras-chave, conectivos temporais ("Certo dia...", "De repente...", "Por fim...") e suporte individualizado na caligrafia e segmenta\xE7\xE3o de palavras.',
        challenge: "Desafiar a dupla a incorporar um di\xE1logo dram\xE1tico com travess\xE3o e ponto de exclama\xE7\xE3o no cl\xEDmax, al\xE9m de criar uma reviravolta c\xF4mica na trama.",
        step_by_step: [
          "Formar duplas complementares por ZDP (um redator com repert\xF3rio ampliado e um colega em desenvolvimento).",
          "Fase 1 (15 min): Planejamento e rascunho do roteiro em 3 atos.",
          "Fase 2 (20 min): Escrita autoral da narrativa a quatro m\xE3os e ilustra\xE7\xE3o do \xE1pice.",
          "Fase 3 (5 min): Leitura em voz baixa para revis\xE3o ortogr\xE1fica e pontua\xE7\xE3o com o aux\xEDlio do professor."
        ]
      },
      moment4: {
        moment: 4,
        moment_name: "Momento 4: Revis\xE3o, Sistematiza\xE7\xE3o e Registro",
        activity_name: "Sarau Rel\xE2mpago e Varal de Hist\xF3rias Autorais",
        duration_minutes: 15,
        materials: ["Varal de barbante e pregadores decorados", "Livro coletivo da turma", "C\xE2mera/tablet"],
        description: "Socializa\xE7\xE3o das narrativas atrav\xE9s de um Sarau Liter\xE1rio Rel\xE2mpago. Cada dupla exp\xF5e seu conto no Varal de Hist\xF3rias Autorais da sala de aula e participa da avalia\xE7\xE3o formativa dialogada, registrando a produ\xE7\xE3o no Livro Coletivo da Turma.",
        step_by_step: [
          "Fixar os contos produzidos no varal de barbante com pregadores decorados.",
          "Realizar a leitura de excertos marcantes escolhidos pelos pr\xF3prios alunos no Sarau Rel\xE2mpago.",
          "Sistematizar as qualidades textuais observadas no quadro e celebrar as conquistas coletivas.",
          "Fotografar o varal e as p\xE1ginas dos contos para o portf\xF3lio digital formativo da turma."
        ]
      }
    },
    general_notes: "Plano com 80 minutos de dura\xE7\xE3o total. Foco em produ\xE7\xE3o escrita autoral e colabora\xE7\xE3o.",
    created_at: (/* @__PURE__ */ new Date()).toISOString()
  }
];

// src/data/ativaMatrix.ts
var ATIVA_COMPETENCY_TREE = [
  // ========================== LEITURA (L) ==========================
  {
    code: "L1",
    name: "Discrimina\xE7\xE3o Fonol\xF3gica Inicial",
    track: "Leitura",
    level: "Desbravador",
    grade_level: "1\xBA Ano",
    description: "Discrimina sons das letras no in\xEDcio de uma s\xEDlaba (ex.: PA x BA; TI x DI, etc.).",
    objective: "Consci\xEAncia fon\xEAmica de contraste consonantal.",
    cognitiveAxis: "Consci\xEAncia Fonol\xF3gica",
    isEssential: true
  },
  {
    code: "L2",
    name: "Discrimina\xE7\xE3o de Rimas Finais",
    track: "Leitura",
    level: "Desbravador",
    grade_level: "1\xBA Ano",
    description: "Discrimina sons semelhantes no final da palavra (rimas como: p\xE3o - ch\xE3o e fim - sim).",
    objective: "Reconhecimento auditivo e pareamento de rimas po\xE9ticas.",
    cognitiveAxis: "Consci\xEAncia Fonol\xF3gica",
    isEssential: true
  },
  {
    code: "L3",
    name: "Reconhecimento de Letras do Alfabeto",
    track: "Leitura",
    level: "Desbravador",
    grade_level: "1\xBA Ano",
    description: "Reconhece as letras do alfabeto: discrimina letras a partir de outras representa\xE7\xF5es gr\xE1ficas (desenhos, numerais).",
    objective: "Diferencia\xE7\xE3o visual de signos alfab\xE9ticos.",
    cognitiveAxis: "Princ\xEDpio Alfab\xE9tico",
    isEssential: true
  },
  {
    code: "L4",
    name: "Reconhecimento das Letras do Pr\xF3prio Nome",
    track: "Leitura",
    level: "Desbravador",
    grade_level: "1\xBA Ano",
    description: "Reconhece as letras do alfabeto: discrimina as letras do seu pr\xF3prio nome.",
    objective: "Identidade e fun\xE7\xE3o social do nome.",
    cognitiveAxis: "Princ\xEDpio Alfab\xE9tico"
  },
  {
    code: "L5",
    name: "Identifica\xE7\xE3o de Vogais",
    track: "Leitura",
    level: "Desbravador",
    grade_level: "1\xBA Ano",
    description: "Reconhece as letras do alfabeto: identifica vogais (A - E - I - O - U).",
    objective: "N\xFAcleo sil\xE1bico da l\xEDngua portuguesa.",
    cognitiveAxis: "Grafema-Fonema",
    isEssential: true
  },
  {
    code: "L6",
    name: "Consoantes Frequentes I",
    track: "Leitura",
    level: "Desbravador",
    grade_level: "1\xBA Ano",
    description: "Reconhece as consoantes mais frequentes (M, N, P, B, T, D, L).",
    objective: "Reconhecimento r\xE1pido de consoantes oclusivas e nasais.",
    cognitiveAxis: "Grafema-Fonema",
    isEssential: true
  },
  {
    code: "L7",
    name: "Consoantes Frequentes II",
    track: "Leitura",
    level: "Desbravador",
    grade_level: "1\xBA Ano",
    description: "Reconhece as consoantes frequentes (C, Q, G, F, V, R, S, Z).",
    objective: "Reconhecimento de fricativas e velares.",
    cognitiveAxis: "Grafema-Fonema",
    isEssential: true
  },
  {
    code: "L9",
    name: "Rela\xE7\xE3o Grafema/Fonema: Vogais",
    track: "Leitura",
    level: "Desbravador",
    grade_level: "1\xBA Ano",
    description: "Associa as letras do alfabeto aos seus respectivos sons: vogais (A - E - I - O - U).",
    objective: "Vocaliza\xE7\xE3o correta dos sons voc\xE1licos.",
    cognitiveAxis: "Decodifica\xE7\xE3o",
    isEssential: true
  },
  {
    code: "L10",
    name: "Rela\xE7\xE3o Grafema/Fonema: Consoantes I",
    track: "Leitura",
    level: "Desbravador",
    grade_level: "1\xBA Ano",
    description: "Associa as letras do alfabeto aos seus respectivos sons: consoantes frequentes (M, N, P, B, T, D, L).",
    objective: "Articula\xE7\xE3o sonora consonantal.",
    cognitiveAxis: "Decodifica\xE7\xE3o",
    isEssential: true
  },
  {
    code: "L13",
    name: "Composi\xE7\xE3o de Palavras por S\xEDlabas Can\xF4nicas",
    track: "Leitura",
    level: "Desbravador",
    grade_level: "1\xBA Ano",
    description: "Comp\xF5e palavras a partir de s\xEDlabas can\xF4nicas: PA, BA, TA, DA, LA.",
    objective: "S\xEDntese sil\xE1bica em palavras diss\xEDlabas.",
    cognitiveAxis: "Flu\xEAncia Leitora",
    isEssential: true
  },
  {
    code: "L26",
    name: "Identifica\xE7\xE3o de Personagem Principal",
    track: "Leitura",
    level: "Desbravador",
    grade_level: "1\xBA Ano",
    description: "Identifica personagem principal de um texto curto e ilustrado.",
    objective: "Compreens\xE3o de narrativa simples.",
    cognitiveAxis: "Compreens\xE3o Leitora",
    isEssential: true
  },
  {
    code: "L27",
    name: "Identifica\xE7\xE3o de Assunto Principal",
    track: "Leitura",
    level: "Desbravador",
    grade_level: "1\xBA Ano",
    description: "Identifica assunto principal de um texto curto e ilustrado.",
    objective: "Ideia central em f\xE1bulas e parlendas.",
    cognitiveAxis: "Compreens\xE3o Leitora",
    isEssential: true
  },
  {
    code: "L34",
    name: "Sin\xF4nimos e Prefixo de Nega\xE7\xE3o",
    track: "Leitura",
    level: "Desbravador",
    grade_level: "2\xBA Ano",
    description: "Identifica e compreende sin\xF4nimos de palavras e reconhece ant\xF4nimos pelo acr\xE9scimo do prefixo in-/im-.",
    objective: "Morfologia lexical b\xE1sica.",
    cognitiveAxis: "Vocabul\xE1rio",
    isEssential: true
  },
  {
    code: "L37",
    name: "Leitura com Autonomia no N\xEDvel Desbravador",
    track: "Leitura",
    level: "Desbravador",
    grade_level: "2\xBA Ano",
    description: "L\xEA textos de DESBRAVADOR - Identifica informa\xE7\xF5es expl\xEDcitas em textos curtos contextualizados (placas, bilhetes, cantigas).",
    objective: "Leitura independente com compreens\xE3o literal.",
    cognitiveAxis: "Flu\xEAncia e Autonomia",
    isEssential: true
  },
  {
    code: "L38",
    name: "Classifica\xE7\xE3o Sil\xE1bica",
    track: "Leitura",
    level: "Mochileiro",
    grade_level: "3\xBA Ano",
    description: "Identifica o n\xFAmero de s\xEDlabas das palavras, classificando-as em monoss\xEDlabas, diss\xEDlabas, triss\xEDlabas e poliss\xEDlabas.",
    objective: "Segmenta\xE7\xE3o fonol\xF3gica de palavras complexas.",
    cognitiveAxis: "Morfologia",
    isEssential: true
  },
  {
    code: "L39",
    name: "Classifica\xE7\xE3o da S\xEDlaba T\xF4nica",
    track: "Leitura",
    level: "Mochileiro",
    grade_level: "3\xBA Ano",
    description: "Identifica a s\xEDlaba t\xF4nica das palavras e as classifica em ox\xEDtonas, parox\xEDtonas e proparox\xEDtonas.",
    objective: "Pros\xF3dia e acentua\xE7\xE3o gr\xE1fica.",
    cognitiveAxis: "Fonologia e Ortografia",
    isEssential: true
  },
  {
    code: "L41",
    name: "Identifica\xE7\xE3o de Substantivos",
    track: "Leitura",
    level: "Mochileiro",
    grade_level: "3\xBA Ano",
    description: "Identifica substantivos em senten\xE7as e compreende suas fun\xE7\xF5es nucleares.",
    objective: "Classes gramaticais funcionais.",
    cognitiveAxis: "Morfossintaxe",
    isEssential: true
  },
  {
    code: "L42",
    name: "Infer\xEAncia de Significado por Contexto",
    track: "Leitura",
    level: "Mochileiro",
    grade_level: "3\xBA Ano",
    description: "Relaciona informa\xE7\xF5es do texto para inferir o sentido de uma palavra ou express\xE3o desconhecida.",
    objective: "Infer\xEAncia sem\xE2ntica contextual.",
    cognitiveAxis: "Compreens\xE3o Leitora",
    isEssential: true
  },
  {
    code: "L45",
    name: "Textos Instrucionais e Injuntivos",
    track: "Leitura",
    level: "Mochileiro",
    grade_level: "3\xBA Ano",
    description: "L\xEA e compreende, com autonomia, textos injuntivos instrucionais (receitas, manuais de regras e montagem).",
    objective: "G\xEAneros da vida pr\xE1tica.",
    cognitiveAxis: "G\xEAneros Textuais",
    isEssential: true
  },
  {
    code: "L49",
    name: "Leitura Aut\xF4noma de N\xEDvel Mochileiro",
    track: "Leitura",
    level: "Mochileiro",
    grade_level: "3\xBA Ano",
    description: "L\xEA e interpreta textos do n\xEDvel MOCHILEIRO - Identifica informa\xE7\xF5es expl\xEDcitas em receitas, cartas e propagandas.",
    objective: "Consolida\xE7\xE3o de leitura aut\xF4noma.",
    cognitiveAxis: "Flu\xEAncia e Compreens\xE3o",
    isEssential: true
  },
  {
    code: "L52",
    name: "Rela\xE7\xF5es Coesivas Impl\xEDcitas",
    track: "Leitura",
    level: "Navegador",
    grade_level: "4\xBA Ano",
    description: "Entende rela\xE7\xF5es dentro de partes delimitadas de um texto quando as informa\xE7\xF5es n\xE3o aparecem em destaque.",
    objective: "Coes\xE3o referencial profunda.",
    cognitiveAxis: "Compreens\xE3o Textual",
    isEssential: true
  },
  {
    code: "L62",
    name: "Distin\xE7\xE3o entre Fato e Opini\xE3o",
    track: "Leitura",
    level: "Navegador",
    grade_level: "4\xBA Ano",
    description: "Distingue com seguran\xE7a um fato objetivo de uma opini\xE3o expressa relativa a esse fato.",
    objective: "Leitura cr\xEDtica para cidadania.",
    cognitiveAxis: "Pensamento Cr\xEDtico",
    isEssential: true
  },
  {
    code: "L66",
    name: "Estrutura Narrativa Ficcionais",
    track: "Leitura",
    level: "Mergulhador",
    grade_level: "5\xBA Ano",
    description: "L\xEA e compreende narrativas ficcionais observando enredo, tempo, espa\xE7o, personagens e discurso direto/indireto.",
    objective: "Aprecia\xE7\xE3o liter\xE1ria estruturada.",
    cognitiveAxis: "Literatura e Narrativa",
    isEssential: true
  },
  {
    code: "L76",
    name: "Compara\xE7\xE3o de Fontes e M\xEDdias",
    track: "Leitura",
    level: "Mergulhador",
    grade_level: "5\xBA Ano",
    description: "Compara informa\xE7\xF5es sobre um mesmo fato veiculadas em diferentes m\xEDdias e avalia confiabilidade.",
    objective: "Letramento midi\xE1tico contra desinforma\xE7\xE3o.",
    cognitiveAxis: "Letramento Midi\xE1tico",
    isEssential: true
  },
  {
    code: "L86",
    name: "An\xE1lise de Textos Argumentativos",
    track: "Leitura",
    level: "Alpinista",
    grade_level: "6\xBA Ano",
    description: "Identifica e avalia teses, opini\xF5es e argumentos em cartas de leitor, artigos de opini\xE3o e resenhas cr\xEDticas.",
    objective: "Reconhecimento da estrutura dissertativa.",
    cognitiveAxis: "Argumenta\xE7\xE3o",
    isEssential: true
  },
  {
    code: "L105",
    name: "Rela\xE7\xF5es L\xF3gico-Discursivas Avan\xE7adas",
    track: "Leitura",
    level: "Aviador",
    grade_level: "7\xBA Ano",
    description: "Estabelece rela\xE7\xF5es l\xF3gico-discursivas: causa/efeito, tese/argumentos, problema/solu\xE7\xE3o em textos n\xE3o familiares.",
    objective: "Interpreta\xE7\xE3o inferencial superior.",
    cognitiveAxis: "L\xF3gica Textual",
    isEssential: true
  },
  {
    code: "L144",
    name: "Interpreta\xE7\xE3o e Intertextualidade Global",
    track: "Leitura",
    level: "Astronauta",
    grade_level: "9\xBA Ano",
    description: "L\xEA e interpreta textos complexos (not\xEDcias, ensaios, poesias), aplicando intertextualidade e avaliando argumentos.",
    objective: "Pleno dom\xEDnio cr\xEDtico da l\xEDngua.",
    cognitiveAxis: "Intertextualidade e Cr\xEDtica",
    isEssential: true
  },
  // ========================== MATEMÁTICA (MA / MB / MC) ==========================
  {
    code: "MA1",
    name: "N\xFAmeros no Cotidiano",
    track: "Matem\xE1tica",
    level: "Desbravador",
    grade_level: "1\xBA Ano",
    description: "Reconhece os n\xFAmeros e seus usos frequentes no cotidiano (contagem, c\xF3digo, ordem e medida).",
    objective: "Sentido num\xE9rico e utilidade social do n\xFAmero.",
    cognitiveAxis: "N\xFAmeros e \xC1lgebra",
    isEssential: true
  },
  {
    code: "MA2",
    name: "Compara\xE7\xE3o de Quantidades (Subitizing)",
    track: "Matem\xE1tica",
    level: "Desbravador",
    grade_level: "1\xBA Ano",
    description: "Compara quantidades at\xE9 10, sem contar (estimativa perceptiva visual).",
    objective: "Percep\xE7\xE3o de magnitude num\xE9rica.",
    cognitiveAxis: "N\xFAmeros e \xC1lgebra",
    isEssential: true
  },
  {
    code: "MA3",
    name: "Contagem e Reta Num\xE9rica at\xE9 10",
    track: "Matem\xE1tica",
    level: "Desbravador",
    grade_level: "1\xBA Ano",
    description: "Conta, representa e grafa n\xFAmeros at\xE9 10 na reta num\xE9rica e os relaciona \xE0 sua respectiva quantidade.",
    objective: "Correspond\xEAncia biun\xEDvoca e cardinalidade.",
    cognitiveAxis: "N\xFAmeros e \xC1lgebra",
    isEssential: true
  },
  {
    code: "MA7",
    name: "Reta Num\xE9rica at\xE9 100",
    track: "Matem\xE1tica",
    level: "Desbravador",
    grade_level: "1\xBA Ano",
    description: "Conta, representa e grafa n\xFAmeros naturais at\xE9 100 na reta num\xE9rica.",
    objective: "Sequ\xEAncia num\xE9rica e ordena\xE7\xE3o.",
    cognitiveAxis: "N\xFAmeros e \xC1lgebra",
    isEssential: true
  },
  {
    code: "MA9",
    name: "Fatos B\xE1sicos da Adi\xE7\xE3o Concreta",
    track: "Matem\xE1tica",
    level: "Desbravador",
    grade_level: "1\xBA Ano",
    description: "Utiliza fatos b\xE1sicos da adi\xE7\xE3o com o aux\xEDlio de material manipul\xE1vel concreto.",
    objective: "Conceito de juntar e acrescentar.",
    cognitiveAxis: "Opera\xE7\xF5es Fundamentais",
    isEssential: true
  },
  {
    code: "MA11",
    name: "Valor Posicional e Fun\xE7\xE3o do Zero",
    track: "Matem\xE1tica",
    level: "Desbravador",
    grade_level: "2\xBA Ano",
    description: "Compreende o valor posicional de unidades e dezenas e a fun\xE7\xE3o do zero no sistema decimal.",
    objective: "Base decimal e reagrupamento.",
    cognitiveAxis: "Sistema Decimal",
    isEssential: true
  },
  {
    code: "MA15",
    name: "Fatos B\xE1sicos da Subtra\xE7\xE3o",
    track: "Matem\xE1tica",
    level: "Mochileiro",
    grade_level: "2\xBA / 3\xBA Ano",
    description: "Utiliza os fatos b\xE1sicos da subtra\xE7\xE3o (conceito de tirar, comparar e completar diferen\xE7as).",
    objective: "Racioc\xEDnio subtrativo com e sem suporte concreto.",
    cognitiveAxis: "Opera\xE7\xF5es Fundamentais",
    isEssential: true
  },
  {
    code: "MA19",
    name: "Algoritmo da Adi\xE7\xE3o e Subtra\xE7\xE3o com Reserva",
    track: "Matem\xE1tica",
    level: "Desbravador",
    grade_level: "2\xBA Ano",
    description: "Aplica o algoritmo da adi\xE7\xE3o e da subtra\xE7\xE3o com reserva em n\xFAmeros naturais de at\xE9 duas ordens.",
    objective: "T\xE9cnica operat\xF3ria formal com reagrupamento.",
    cognitiveAxis: "Opera\xE7\xF5es Fundamentais",
    isEssential: true
  },
  {
    code: "MA23",
    name: "N\xFAmeros at\xE9 1.000",
    track: "Matem\xE1tica",
    level: "Mochileiro",
    grade_level: "3\xBA Ano",
    description: "Compara, grafa e ordena n\xFAmeros naturais at\xE9 1.000 na reta num\xE9rica e escreve por extenso.",
    objective: "Compreens\xE3o da centena e milhar.",
    cognitiveAxis: "N\xFAmeros e \xC1lgebra",
    isEssential: true
  },
  {
    code: "MA26",
    name: "Fatos B\xE1sicos da Multiplica\xE7\xE3o (Tabuada)",
    track: "Matem\xE1tica",
    level: "Mochileiro",
    grade_level: "3\xBA Ano",
    description: "Utiliza os fatos b\xE1sicos da multiplica\xE7\xE3o construindo as rela\xE7\xF5es da tabuada.",
    objective: "Adi\xE7\xE3o de parcelas iguais e matriz retangular.",
    cognitiveAxis: "Multiplica\xE7\xE3o e Divis\xE3o",
    isEssential: true
  },
  {
    code: "MA30",
    name: "Fatos B\xE1sicos da Divis\xE3o",
    track: "Matem\xE1tica",
    level: "Mochileiro",
    grade_level: "3\xBA Ano",
    description: "Utiliza os fatos b\xE1sicos da divis\xE3o compreendendo parti\xE7\xE3o equitativa e medida.",
    objective: "Distribui\xE7\xE3o igualit\xE1ria e verifica\xE7\xE3o.",
    cognitiveAxis: "Multiplica\xE7\xE3o e Divis\xE3o",
    isEssential: true
  },
  {
    code: "MA34",
    name: "Algoritmo da Divis\xE3o por Uma Ordem",
    track: "Matem\xE1tica",
    level: "Navegador",
    grade_level: "4\xBA Ano",
    description: "Aplica o algoritmo formal da divis\xE3o com divisor natural de uma ordem.",
    objective: "C\xE1lculo de quociente e resto com exatid\xE3o.",
    cognitiveAxis: "Multiplica\xE7\xE3o e Divis\xE3o",
    isEssential: true
  },
  {
    code: "MA44",
    name: "Representa\xE7\xE3o de N\xFAmeros Fracion\xE1rios",
    track: "Matem\xE1tica",
    level: "Mergulhador",
    grade_level: "5\xBA Ano",
    description: "Identifica, compreende e representa n\xFAmeros fracion\xE1rios a partir de rela\xE7\xF5es parte-todo.",
    objective: "Sentido fracion\xE1rio e fra\xE7\xE3o como operador.",
    cognitiveAxis: "N\xFAmeros Racionais",
    isEssential: true
  },
  {
    code: "MA53",
    name: "Opera\xE7\xF5es com N\xFAmeros Decimais",
    track: "Matem\xE1tica",
    level: "Alpinista",
    grade_level: "6\xBA Ano",
    description: "Resolve as quatro opera\xE7\xF5es fundamentais com n\xFAmeros decimais no sistema monet\xE1rio e medidas.",
    objective: "C\xE1lculo com casas decimais e alinhamento de v\xEDrgula.",
    cognitiveAxis: "N\xFAmeros Racionais",
    isEssential: true
  },
  {
    code: "MA71",
    name: "Proporcionalidade e Regra de Tr\xEAs",
    track: "Matem\xE1tica",
    level: "Aviador",
    grade_level: "7\xBA Ano",
    description: "Compreende e aplica o conceito de raz\xE3o, propor\xE7\xE3o e a regra de tr\xEAs simples em situa\xE7\xF5es pr\xE1ticas.",
    objective: "Racioc\xEDnio proporcional multiplicativo.",
    cognitiveAxis: "\xC1lgebra e Fun\xE7\xF5es",
    isEssential: true
  },
  {
    code: "MA92",
    name: "Equa\xE7\xF5es de 2\xBA Grau e Bh\xE1skara",
    track: "Matem\xE1tica",
    level: "Astronauta",
    grade_level: "9\xBA Ano",
    description: "Identifica e compreende equa\xE7\xF5es completas e incompletas do 2\xBA grau, aplicando a f\xF3rmula de Bh\xE1skara.",
    objective: "Resolu\xE7\xE3o anal\xEDtica de equa\xE7\xF5es quadr\xE1ticas.",
    cognitiveAxis: "\xC1lgebra Superior",
    isEssential: true
  },
  // ========================== REDAÇÃO / ESCRITA (E) ==========================
  {
    code: "E1",
    name: "Preens\xE3o e Tra\xE7ado Motor do L\xE1pis",
    track: "Reda\xE7\xE3o",
    level: "Desbravador",
    grade_level: "1\xBA Ano",
    description: "Segura o l\xE1pis com preens\xE3o apropriada e faz press\xE3o adequada sobre o papel (letras bast\xE3o).",
    objective: "Coordena\xE7\xE3o psicomotora e tra\xE7ado leg\xEDvel.",
    cognitiveAxis: "Grafomotricidade"
  },
  {
    code: "E5",
    name: "Escrita com Correspond\xEAncia Sonora Direta",
    track: "Reda\xE7\xE3o",
    level: "Desbravador",
    grade_level: "1\xBA Ano",
    description: "Escreve palavras usando correspond\xEAncia direta entre letra e som (hip\xF3tese alfab\xE9tica inicial).",
    objective: "Registro alfab\xE9tico aut\xF4nomo.",
    cognitiveAxis: "Aquisi\xE7\xE3o da Escrita"
  },
  {
    code: "E18",
    name: "Ditado de Palavras com Regularidades",
    track: "Reda\xE7\xE3o",
    level: "Desbravador",
    grade_level: "1\xBA Ano",
    description: "Realiza ditado de palavras com correspond\xEAncia regular direta e contextual (C/QU, G/GU, R/RR, M/N antes de P/B).",
    objective: "Ortografia inicial estruturada.",
    cognitiveAxis: "Ortografia"
  },
  {
    code: "E23",
    name: "Senten\xE7as com Sujeito e Verbo",
    track: "Reda\xE7\xE3o",
    level: "Mochileiro",
    grade_level: "3\xBA Ano",
    description: "Escreve senten\xE7as completas com sujeito e verbo, aplicando concord\xE2ncia e pontua\xE7\xE3o terminal.",
    objective: "Constru\xE7\xE3o da frase can\xF4nica.",
    cognitiveAxis: "Estrutura\xE7\xE3o Sint\xE1tica"
  },
  {
    code: "E34",
    name: "Estrutura Narrativa: In\xEDcio, Meio e Fim",
    track: "Reda\xE7\xE3o",
    level: "Navegador",
    grade_level: "4\xBA Ano",
    description: "Produz texto aplicando com clareza a estrutura de uma narrativa com come\xE7o, cl\xEDmax e desfecho.",
    objective: "Progress\xE3o temporal e encadeamento de eventos.",
    cognitiveAxis: "G\xEAneros Liter\xE1rios"
  },
  {
    code: "E55",
    name: "Texto Argumentativo com Opini\xE3o Fundamentada",
    track: "Reda\xE7\xE3o",
    level: "Alpinista",
    grade_level: "6\xBA Ano",
    description: "Produz textos argumentativos expressando ideias e opini\xF5es com recursos lingu\xEDsticos de persuas\xE3o.",
    objective: "Defesa de ponto de vista com justificativas.",
    cognitiveAxis: "Disserta\xE7\xE3o e Argumenta\xE7\xE3o"
  },
  {
    code: "E72",
    name: "Produ\xE7\xE3o Multimodal de N\xEDvel Astronauta",
    track: "Reda\xE7\xE3o",
    level: "Astronauta",
    grade_level: "9\xBA Ano",
    description: "Produz textos de n\xEDvel ASTRONAUTA integrando diferentes tipos textuais, recursos multimidi\xE1ticos e adequa\xE7\xE3o formal.",
    objective: "Comunica\xE7\xE3o complexa, autoral e cidad\xE3.",
    cognitiveAxis: "Autoria Avan\xE7ada"
  },
  // ========================== INGLÊS (IL / IR / IS / IW) ==========================
  {
    code: "IL2",
    name: "Reconhecimento de Palavras em Ingl\xEAs",
    track: "Ingl\xEAs",
    level: "Desbravador",
    grade_level: "1\xBA e 2\xBA Ano",
    description: "Reconhece palavras como pertencentes \xE0 l\xEDngua inglesa quando as escuta no ambiente.",
    objective: "Identifica\xE7\xE3o perceptual de sonoridade em l\xEDngua estrangeira.",
    cognitiveAxis: "Recep\xE7\xE3o Auditiva",
    isEssential: true
  },
  {
    code: "IL3",
    name: "Cumprimentos em Ingl\xEAs",
    track: "Ingl\xEAs",
    level: "Desbravador",
    grade_level: "1\xBA e 2\xBA Ano",
    description: "Identifica cumprimentos cotidianos em ingl\xEAs (Hello, Good morning, Bye) ao escut\xE1-los.",
    objective: "Sauda\xE7\xF5es sociais e f\xF3rmulas de cortesia.",
    cognitiveAxis: "Comunica\xE7\xE3o Interpessoal",
    isEssential: true
  },
  {
    code: "IR10",
    name: "Compreens\xE3o de Adjetivos B\xE1sicos",
    track: "Ingl\xEAs",
    level: "Mochileiro",
    grade_level: "3\xBA Ano",
    description: "Compreende adjetivos descritivos comuns (big, small, hot, happy) em ora\xE7\xF5es simples em ingl\xEAs.",
    objective: "Expans\xE3o de vocabul\xE1rio descritivo.",
    cognitiveAxis: "Vocabul\xE1rio e Sintaxe",
    isEssential: true
  },
  {
    code: "IS8",
    name: "Apresenta\xE7\xE3o Pessoal em Ingl\xEAs",
    track: "Ingl\xEAs",
    level: "Mochileiro",
    grade_level: "3\xBA Ano",
    description: "Consegue se apresentar oralmente e fornecer dados pessoais elementares (nome, idade, prefer\xEAncias).",
    objective: "Express\xE3o oral aut\xEAntica em ingl\xEAs.",
    cognitiveAxis: "Flu\xEAncia Oral"
  },
  // ========================== DESCOBERTA (CIÊNCIAS) ==========================
  {
    code: "D1",
    name: "Observa\xE7\xE3o do Ambiente e Seres Vivos",
    track: "Descoberta",
    level: "Desbravador",
    grade_level: "1\xBA e 2\xBA Ano",
    description: "Identifica caracter\xEDsticas dos seres vivos e dos elementos n\xE3o vivos do ambiente imediato.",
    objective: "Consci\xEAncia ecol\xF3gica e observa\xE7\xE3o atenta.",
    cognitiveAxis: "Ecologia e Investiga\xE7\xE3o",
    isEssential: true
  },
  {
    code: "D6",
    name: "Ciclo da \xC1gua e Estados F\xEDsicos",
    track: "Descoberta",
    level: "Mochileiro",
    grade_level: "3\xBA Ano",
    description: "Compreende o ciclo hidrol\xF3gico e identifica os estados f\xEDsicos da mat\xE9ria em experimentos pr\xE1ticos.",
    objective: "Transforma\xE7\xF5es da mat\xE9ria e recursos h\xEDdricos.",
    cognitiveAxis: "F\xEDsica e Clima",
    isEssential: true
  },
  {
    code: "D15",
    name: "Corpo Humano e H\xE1bitos Saud\xE1veis",
    track: "Descoberta",
    level: "Navegador",
    grade_level: "4\xBA e 5\xBA Ano",
    description: "Reconhece o funcionamento integrado dos sistemas digest\xF3rio e respirat\xF3rio e a import\xE2ncia da nutri\xE7\xE3o.",
    objective: "Promo\xE7\xE3o da sa\xFAde e autocuidado.",
    cognitiveAxis: "Biologia Humana",
    isEssential: true
  },
  // ========================== HABILIDADES PARA A VIDA (H) ==========================
  {
    code: "H1",
    name: "Controle de Aten\xE7\xE3o e Foco na Tarefa",
    track: "Habilidades para a Vida",
    level: "Desbravador",
    grade_level: "Multisseriado",
    description: "\xC9 capaz de manter a aten\xE7\xE3o sustentada numa tarefa de sala de aula at\xE9 finaliz\xE1-la.",
    objective: "Fun\xE7\xE3o executiva de foco e persist\xEAncia.",
    cognitiveAxis: "Pensar (Cogni\xE7\xE3o)",
    isEssential: true
  },
  {
    code: "H2",
    name: "Controle Inibit\xF3rio de Impulsos",
    track: "Habilidades para a Vida",
    level: "Desbravador",
    grade_level: "Multisseriado",
    description: "\xC9 capaz de inibir comportamentos impulsivos, aguardar a vez de falar e seguir combinados.",
    objective: "Autorregula\xE7\xE3o da conduta em grupo.",
    cognitiveAxis: "Pensar (Cogni\xE7\xE3o)",
    isEssential: true
  },
  {
    code: "H6",
    name: "Nomea\xE7\xE3o de Emo\xE7\xF5es Pr\xF3prias",
    track: "Habilidades para a Vida",
    level: "Desbravador",
    grade_level: "Multisseriado",
    description: "Consegue reconhecer e nomear emo\xE7\xF5es que sente (alegria, medo, raiva, tristeza, ansiedade).",
    objective: "Alfabetiza\xE7\xE3o emocional e consci\xEAncia de si.",
    cognitiveAxis: "Sentir (Emo\xE7\xE3o)",
    isEssential: true
  },
  {
    code: "H7",
    name: "Empatia e Percep\xE7\xE3o do Outro",
    track: "Habilidades para a Vida",
    level: "Mochileiro",
    grade_level: "Multisseriado",
    description: "Consegue reconhecer e nomear as emo\xE7\xF5es que os colegas e adultos est\xE3o demonstrando sentir.",
    objective: "Desenvolvimento da perspectiva e empatia ativa.",
    cognitiveAxis: "Sentir (Emo\xE7\xE3o)",
    isEssential: true
  },
  {
    code: "H11",
    name: "Explora\xE7\xE3o de Pontos Fortes e Metas",
    track: "Habilidades para a Vida",
    level: "Navegador",
    grade_level: "Multisseriado",
    description: "Conhece e explora seus pontos fortes e consegue tra\xE7ar estrat\xE9gias para superar suas limita\xE7\xF5es.",
    objective: "Autoefic\xE1cia e plano de crescimento pessoal.",
    cognitiveAxis: "Autoconhecimento",
    isEssential: true
  },
  {
    code: "H14",
    name: "Persist\xEAncia Diante de Desafios Dif\xEDceis",
    track: "Habilidades para a Vida",
    level: "Mergulhador",
    grade_level: "Multisseriado",
    description: "Demonstra a habilidade de persistir em tarefas dif\xEDceis sem desistir precocemente.",
    objective: "Resili\xEAncia e mentalidade de crescimento.",
    cognitiveAxis: "Autoconhecimento",
    isEssential: true
  },
  {
    code: "H16",
    name: "A\xE7\xE3o Pr\xF3-Social e Ajuda M\xFAtua",
    track: "Habilidades para a Vida",
    level: "Alpinista",
    grade_level: "Multisseriado",
    description: "Consegue perceber indicativos de como os outros est\xE3o se sentindo e atua ativamente para ajudar.",
    objective: "Cidadania colaborativa e solidariedade.",
    cognitiveAxis: "Contribuir & Retribuir",
    isEssential: true
  },
  {
    code: "H21",
    name: "Resolu\xE7\xE3o Positiva de Conflitos",
    track: "Habilidades para a Vida",
    level: "Astronauta",
    grade_level: "Multisseriado",
    description: "Identifica e pratica comportamentos adequados de escuta e media\xE7\xE3o que resultam em resolu\xE7\xE3o pac\xEDfica de conflitos.",
    objective: "Cultura de paz e media\xE7\xE3o entre pares.",
    cognitiveAxis: "Autossupera\xE7\xE3o",
    isEssential: true
  }
];

// src/data/questionGenerator.ts
function shuffle(array) {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
var TRACK_SPECIFIC_POOLS = {
  // --- LEITURA ---
  L1: [
    {
      statement: 'Qual das palavras abaixo come\xE7a com o mesmo som inicial da palavra "BOLA"?',
      correct: "BONECA",
      distractors: ["PATO", "CASA", "GATO"],
      explanation: '"BOLA" e "BONECA" come\xE7am com o mesmo fonema /b/.'
    },
    {
      statement: 'Descubra a palavra que come\xE7a com o mesmo som da palavra "PIPA":',
      correct: "PATO",
      distractors: ["BALA", "DADO", "MESA"],
      explanation: '"PIPA" e "PATO" iniciam com o fonema /p/.'
    },
    {
      statement: 'Qual palavra come\xE7a com o mesmo som da palavra "TATU"?',
      correct: "TAPETE",
      distractors: ["DADO", "SAPO", "FOCA"],
      explanation: '"TATU" e "TAPETE" come\xE7am com o fonema /t/.'
    },
    {
      statement: 'Qual das palavras abaixo come\xE7a com o mesmo som de "MACACO"?',
      correct: "MALA",
      distractors: ["VACA", "LATA", "FACA"],
      explanation: '"MACACO" e "MALA" compartilham o som inicial /m/.'
    },
    {
      statement: 'Identifique a palavra que inicia com o mesmo som de "SAPO":',
      correct: "SACOLA",
      distractors: ["ZEBRA", "GATO", "RATO"],
      explanation: '"SAPO" e "SACOLA" come\xE7am com o som /s/.'
    },
    {
      statement: 'Qual palavra come\xE7a com o mesmo som de "GATO"?',
      correct: "GOIABA",
      distractors: ["JACAR\xC9", "CASA", "RATO"],
      explanation: '"GATO" e "GOIABA" come\xE7am com o fonema /g/.'
    },
    {
      statement: 'Qual das palavras abaixo tem o mesmo som inicial de "FOCA"?',
      correct: "FADA",
      distractors: ["VACA", "PATO", "BALA"],
      explanation: '"FOCA" e "FADA" come\xE7am com o fonema /f/.'
    },
    {
      statement: 'Descubra a palavra que come\xE7a com o mesmo som de "LUA":',
      correct: "L\xC1PIS",
      distractors: ["RUA", "SUCO", "TELA"],
      explanation: '"LUA" e "L\xC1PIS" iniciam com a consoante /l/.'
    }
  ],
  L2: [
    {
      statement: 'Qual palavra termina com o mesmo som (rima) de "P\xC3O"?',
      correct: "CH\xC3O",
      distractors: ["P\xC9", "BOLO", "SOL"],
      explanation: '"P\xC3O" e "CH\xC3O" compartilham a termina\xE7\xE3o nasal "-\xC3O".'
    },
    {
      statement: 'Qual das palavras abaixo rima com "FIM"?',
      correct: "SIM",
      distractors: ["CASA", "GATO", "LUA"],
      explanation: '"FIM" e "SIM" terminam com o som "-IM".'
    },
    {
      statement: 'Qual palavra rima com "CORA\xC7\xC3O"?',
      correct: "BAL\xC3O",
      distractors: ["MENINO", "FLOR", "RIO"],
      explanation: '"CORA\xC7\xC3O" e "BAL\xC3O" rimam com a termina\xE7\xE3o "-\xC3O".'
    },
    {
      statement: 'Qual palavra rima com "PANELA"?',
      correct: "JANELA",
      distractors: ["PORTA", "MESA", "CADERNO"],
      explanation: '"PANELA" e "JANELA" rimam com "-ELA".'
    },
    {
      statement: 'Descubra a palavra que rima com "CANETA":',
      correct: "BORBOLETA",
      distractors: ["L\xC1PIS", "LIVRO", "MOCHILA"],
      explanation: '"CANETA" e "BORBOLETA" rimam com a termina\xE7\xE3o "-ETA".'
    },
    {
      statement: 'Qual palavra abaixo rima com "DENTE"?',
      correct: "PENTE",
      distractors: ["BOCA", "OLHO", "NARIZ"],
      explanation: '"DENTE" e "PENTE" compartilham a termina\xE7\xE3o "-ENTE".'
    },
    {
      statement: 'Qual palavra rima com "JARDIM"?',
      correct: "PUDIM",
      distractors: ["FLOR", "GRAMA", "\xC1RVORE"],
      explanation: '"JARDIM" e "PUDIM" rimam com a termina\xE7\xE3o sonora "-IM".'
    },
    {
      statement: 'Qual palavra rima com "CASTELO"?',
      correct: "MARTELO",
      distractors: ["REI", "RAINHA", "TORRE"],
      explanation: '"CASTELO" e "MARTELO" rimam com a termina\xE7\xE3o "-ELO".'
    }
  ],
  L3: [
    {
      statement: "Identifique o grupo que cont\xE9m apenas LETRAS do nosso alfabeto:",
      correct: "B, M, A, T",
      distractors: ["3, 7, 9, 2", "\u2605, \u2663, \u2660, \u2666", "@, #, $, %"],
      explanation: "B, M, A, T s\xE3o s\xEDmbolos gr\xE1ficos alfab\xE9ticos."
    },
    {
      statement: "Qual dos seguintes caracteres \xE9 uma letra?",
      correct: "R",
      distractors: ["8", "?", "+"],
      explanation: '"R" \xE9 uma letra (consoante) do alfabeto.'
    },
    {
      statement: "Qual das op\xE7\xF5es possui SOMENTE letras mai\xFAsculas?",
      correct: "G - H - J - K",
      distractors: ["4 - 5 - 6 - 7", "! - ? - . - ,", "a - b - c - d"],
      explanation: "G, H, J, K s\xE3o grafemas alfab\xE9ticos em caixa alta."
    },
    {
      statement: "Em qual das alternativas encontramos apenas letras min\xFAsculas?",
      correct: "p, q, r, s",
      distractors: ["P, Q, R, S", "1, 2, 3, 4", "&, %, $, #"],
      explanation: "p, q, r, s s\xE3o caracteres alfab\xE9ticos min\xFAsculos."
    },
    {
      statement: "Quantas letras comp\xF5em o alfabeto da l\xEDngua portuguesa oficial?",
      correct: "26 letras",
      distractors: ["20 letras", "30 letras", "10 letras"],
      explanation: "O alfabeto da l\xEDngua portuguesa possui 26 letras (incluindo K, W e Y)."
    },
    {
      statement: "Qual das sequ\xEAncias abaixo est\xE1 na ordem alfab\xE9tica correta?",
      correct: "A - B - C - D",
      distractors: ["B - A - D - C", "Z - Y - X - W", "A - C - B - D"],
      explanation: "A, B, C, D segue a ordem can\xF4nica do alfabeto."
    }
  ],
  L4: [
    {
      statement: "Observe a placa: [RUA 12 \u2605]. Qual elemento representa uma LETRA?",
      correct: "R",
      distractors: ["1", "2", "\u2605"],
      explanation: '"R" \xE9 uma letra do alfabeto, enquanto 1 e 2 s\xE3o algarismos e \u2605 \xE9 um \xEDcone.'
    },
    {
      statement: "Em um texto, para que usamos as LETRAS?",
      correct: "Para escrever palavras e expressar a linguagem verbal",
      distractors: [
        "Apenas para fazer contas num\xE9ricas",
        "Somente para ilustrar com desenhos",
        "Para medir temperaturas"
      ],
      explanation: "Letras s\xE3o signos lingu\xEDsticos para a escrita de palavras."
    },
    {
      statement: "Qual item abaixo \xE9 um N\xDAMERO e N\xC3O uma letra?",
      correct: "7",
      distractors: ["F", "M", "T"],
      explanation: '"7" \xE9 um algarismo num\xE9rico ar\xE1bico, n\xE3o uma letra.'
    },
    {
      statement: "Qual dos s\xEDmbolos abaixo \xE9 um SINAL DE PONTUA\xC7\xC3O e n\xE3o uma letra?",
      correct: "?",
      distractors: ["E", "A", "O"],
      explanation: '"?" \xE9 o ponto de interroga\xE7\xE3o.'
    }
  ],
  L5: [
    {
      statement: "Quais s\xE3o as CINCO VOGAIS da l\xEDngua portuguesa?",
      correct: "A, E, I, O, U",
      distractors: ["B, C, D, F, G", "A, B, C, D, E", "L, M, N, P, R"],
      explanation: "As vogais b\xE1sicas do alfabeto s\xE3o A, E, I, O, U."
    },
    {
      statement: "Qual das letras abaixo \xE9 uma VOGAL?",
      correct: "E",
      distractors: ["P", "T", "M"],
      explanation: '"E" \xE9 uma vogal; P, T, M s\xE3o consoantes.'
    },
    {
      statement: 'Na palavra "PIPOCA", quais s\xE3o as vogais presentes?',
      correct: "I, O, A",
      distractors: ["P, C", "P, I, P", "O, C, A"],
      explanation: "Em PIPOCA as vogais s\xE3o I, O, A."
    },
    {
      statement: "Qual das palavras abaixo come\xE7a com uma VOGAL?",
      correct: "AMIGO",
      distractors: ["BOLA", "CASA", "DADO"],
      explanation: '"AMIGO" inicia com a vogal A.'
    }
  ],
  L6: [
    {
      statement: "Qual das letras abaixo \xE9 uma CONSOANTE?",
      correct: "D",
      distractors: ["A", "E", "O"],
      explanation: '"D" \xE9 uma consoante; A, E, O s\xE3o vogais.'
    },
    {
      statement: 'Quantas consoantes existem na palavra "GATO"?',
      correct: "2 consoantes (G e T)",
      distractors: ["4 consoantes", "1 consoante", "3 consoantes"],
      explanation: 'Em "GATO", G e T s\xE3o consoantes; A e O s\xE3o vogais.'
    },
    {
      statement: "Qual das palavras abaixo come\xE7a com uma CONSOANTE?",
      correct: "NAVIO",
      distractors: ["ELEFANTE", "IGLU", "UVA"],
      explanation: '"NAVIO" come\xE7a com a consoante N.'
    },
    {
      statement: "Identifique a op\xE7\xE3o que possui APENAS consoantes:",
      correct: "B, C, D, F",
      distractors: ["A, B, C, D", "E, I, O, U", "A, E, I, O"],
      explanation: "B, C, D e F s\xE3o todas consoantes."
    }
  ],
  L7: [
    {
      statement: 'Qual palavra come\xE7a com o som da letra "T"?',
      correct: "TOMATE",
      distractors: ["DOMINGO", "POMADA", "BOMBA"],
      explanation: '"TOMATE" come\xE7a com o fonema /t/.'
    },
    {
      statement: 'Ao juntar a consoante "P" com a vogal "A", formamos o som:',
      correct: "PA",
      distractors: ["BA", "TA", "DA"],
      explanation: "P + A = PA (/pa/)."
    },
    {
      statement: 'Qual palavra come\xE7a com o som da consoante "V"?',
      correct: "VASSOURA",
      distractors: ["FACA", "BOLA", "PATO"],
      explanation: '"VASSOURA" inicia com a consoante sonora /v/.'
    },
    {
      statement: 'Qual letra completa a palavra "_APO" para formar o nome de um anf\xEDbio verde que pula?',
      correct: "S",
      distractors: ["L", "P", "R"],
      explanation: "S + APO = SAPO."
    }
  ],
  L9: [
    {
      statement: 'Quantas s\xEDlabas (peda\xE7os sonoros) tem a palavra "BO-LE-TI-M"?',
      correct: "3 s\xEDlabas",
      distractors: ["2 s\xEDlabas", "4 s\xEDlabas", "1 s\xEDlaba"],
      explanation: "BO-LE-TIM possui 3 emiss\xF5es sonoras."
    },
    {
      statement: 'Quantas s\xEDlabas tem a palavra "SOL"?',
      correct: "1 s\xEDlaba (monoss\xEDlaba)",
      distractors: ["2 s\xEDlabas", "3 s\xEDlabas", "0 s\xEDlabas"],
      explanation: '"SOL" \xE9 pronunciada em um \xFAnico impulso de voz.'
    },
    {
      statement: "Qual das palavras abaixo \xE9 formada por DUAS s\xEDlabas (diss\xEDlaba)?",
      correct: "CA-SA",
      distractors: ["A-MA-RE-LO", "PI-PO-CA", "P\xC9"],
      explanation: '"CA-SA" tem 2 s\xEDlabas.'
    },
    {
      statement: 'Como fica a separa\xE7\xE3o sil\xE1bica correta da palavra "BORBOLETA"?',
      correct: "BOR - BO - LE - TA",
      distractors: ["BO - RBO - LE - TA", "BORB - O - LE - TA", "BOR - BOL - ETA"],
      explanation: "A parti\xE7\xE3o correta \xE9 BOR-BO-LE-TA (4 s\xEDlabas)."
    }
  ],
  L10: [
    {
      statement: 'Ao juntar as s\xEDlabas "MA" + "LA", qual palavra formamos?',
      correct: "MALA",
      distractors: ["LAMA", "MATA", "LATA"],
      explanation: "MA + LA = MALA."
    },
    {
      statement: 'Juntando as s\xEDlabas "BO" + "LO", formamos:',
      correct: "BOLO",
      distractors: ["LOBO", "BOLA", "BOTE"],
      explanation: "BO + LO = BOLO."
    },
    {
      statement: 'Qual palavra \xE9 formada pelas s\xEDlabas "SA" + "PA" + "TO"?',
      correct: "SAPATO",
      distractors: ["TAPETE", "PACOTE", "SACOLA"],
      explanation: "SA + PA + TO = SAPATO."
    },
    {
      statement: 'Qual \xE9 a primeira s\xEDlaba da palavra "PIPOCA"?',
      correct: "PI",
      distractors: ["PO", "CA", "P"],
      explanation: "A primeira s\xEDlaba \xE9 PI."
    }
  ],
  L13: [
    {
      statement: "Qual das palavras abaixo possui um encontro com consoante no final da s\xEDlaba (CVC)?",
      correct: "PASTA",
      distractors: ["PATO", "BOLO", "CASA"],
      explanation: 'Em "PAS-TA", a primeira s\xEDlaba termina com "S" (CVC).'
    },
    {
      statement: 'Leia a palavra "PRATO". A s\xEDlaba "PRA" \xE9 um exemplo de:',
      correct: "Encontro consonantal (CCV: Consoante + Consoante + Vogal)",
      distractors: ["Vogal isolada", "D\xEDgrafo nasal", "Apenas consoantes"],
      explanation: "P + R + A forma uma estrutura CCV."
    },
    {
      statement: 'Qual palavra \xE9 lida corretamente como "FLOR"?',
      correct: "FLOR",
      distractors: ["FOR", "FOL", "FRO"],
      explanation: "F-L-O-R = FLOR."
    },
    {
      statement: 'Em "LIVRO", qual \xE9 a segunda s\xEDlaba?',
      correct: "VRO",
      distractors: ["RO", "VO", "LIV"],
      explanation: "A divis\xE3o de LIVRO \xE9 LI-VRO, logo a 2\xAA s\xEDlaba \xE9 VRO."
    }
  ],
  // --- MATEMÁTICA ---
  MA1: [
    {
      statement: "Em qual das situa\xE7\xF5es abaixo utilizamos os N\xDAMEROS para identificar um c\xF3digo e n\xE3o para contar?",
      correct: "No n\xFAmero do telefone ou CEP de uma rua",
      distractors: [
        "Ao contar quantos alunos vieram hoje",
        "Ao medir a quantidade de ma\xE7\xE3s na fruteira",
        "Ao somar a pontua\xE7\xE3o de um jogo"
      ],
      explanation: "Telefone e CEP s\xE3o n\xFAmeros usados como c\xF3digo identificador."
    },
    {
      statement: "Onde vemos n\xFAmeros sendo usados para medir o tempo no dia a dia?",
      correct: "No rel\xF3gio de parede e no calend\xE1rio escolar",
      distractors: ["No espelho do banheiro", "Na capa lisa de um caderno", "Na janela da sala"],
      explanation: "Rel\xF3gios e calend\xE1rios expressam unidades num\xE9ricas de tempo."
    },
    {
      statement: "Ao olhar a placa de um carro (ex: ABC-1234), os algarismos servem para:",
      correct: "Identificar unicamente aquele ve\xEDculo",
      distractors: ["Medir a velocidade m\xE1xima", "Pesar o motor", "Contar a quantidade de rodas"],
      explanation: "Placas de ve\xEDculos utilizam numera\xE7\xE3o como c\xF3digo de registro."
    }
  ],
  MA2: [
    {
      statement: "Se voc\xEA tem 4 ma\xE7\xE3s na mesa e ganha mais 3 ma\xE7\xE3s, com quantas ma\xE7\xE3s fica no total?",
      correct: "7 ma\xE7\xE3s",
      distractors: ["6 ma\xE7\xE3s", "8 ma\xE7\xE3s", "5 ma\xE7\xE3s"],
      explanation: "4 + 3 = 7 ma\xE7\xE3s."
    },
    {
      statement: "Conte os dedinhos de uma m\xE3o inteira. Quantos dedinhos temos?",
      correct: "5 dedos",
      distractors: ["4 dedos", "6 dedos", "10 dedos"],
      explanation: "Uma m\xE3o humana t\xEDpica possui 5 dedos."
    },
    {
      statement: "Qual n\xFAmero vem imediatamente depois do 8 na contagem?",
      correct: "9",
      distractors: ["7", "10", "6"],
      explanation: "O sucessor imediato de 8 \xE9 o 9."
    },
    {
      statement: "Qual n\xFAmero vem imediatamente antes do 6 na contagem?",
      correct: "5",
      distractors: ["7", "4", "8"],
      explanation: "O antecessor de 6 \xE9 5."
    }
  ],
  MA3: [
    {
      statement: "Ana tem 8 l\xE1pis de cor e Pedro tem 3 l\xE1pis. Quem tem MAIS l\xE1pis?",
      correct: "Ana tem mais l\xE1pis (8 \xE9 maior que 3)",
      distractors: ["Pedro tem mais l\xE1pis", "Ambos t\xEAm a mesma quantidade", "Pedro tem o dobro"],
      explanation: "8 > 3, logo Ana tem maior quantidade."
    },
    {
      statement: "Uma caixa tem 5 brinquedos e outra tem 5 brinquedos. As quantidades s\xE3o:",
      correct: "Iguais (mesma quantidade)",
      distractors: ["Diferentes", "A primeira tem o dobro", "A segunda tem menos"],
      explanation: "5 \xE9 igual a 5."
    },
    {
      statement: "Qual n\xFAmero \xE9 MENOR: 2 ou 9?",
      correct: "2",
      distractors: ["9", "S\xE3o iguais", "Nenhum dos dois"],
      explanation: "2 representa uma quantidade menor que 9."
    }
  ],
  MA7: [
    {
      statement: "Quanto \xE9 5 + 4?",
      correct: "9",
      distractors: ["8", "10", "7"],
      explanation: "5 + 4 = 9."
    },
    {
      statement: "Em um ninho havia 6 passarinhos. Chegaram mais 2. Quantos passarinhos h\xE1 agora?",
      correct: "8 passarinhos",
      distractors: ["7 passarinhos", "9 passarinhos", "10 passarinhos"],
      explanation: "6 + 2 = 8."
    },
    {
      statement: "Quanto \xE9 3 + 3?",
      correct: "6",
      distractors: ["5", "7", "9"],
      explanation: "3 + 3 = 6."
    },
    {
      statement: "Se somarmos 7 + 0, qual \xE9 o resultado?",
      correct: "7",
      distractors: ["0", "70", "8"],
      explanation: "Zero \xE9 o elemento neutro da adi\xE7\xE3o: 7 + 0 = 7."
    }
  ],
  MA9: [
    {
      statement: "Quanto \xE9 9 - 4?",
      correct: "5",
      distractors: ["6", "4", "3"],
      explanation: "9 - 4 = 5."
    },
    {
      statement: "Havia 7 bal\xF5es na festa e 2 estouraram. Quantos bal\xF5es sobraram?",
      correct: "5 bal\xF5es",
      distractors: ["4 bal\xF5es", "6 bal\xF5es", "9 bal\xF5es"],
      explanation: "7 - 2 = 5."
    },
    {
      statement: "Quanto \xE9 10 - 7?",
      correct: "3",
      distractors: ["2", "4", "5"],
      explanation: "10 - 7 = 3."
    },
    {
      statement: "Se voc\xEA tem 8 figurinhas e d\xE1 8 figurinhas para um amigo, com quantas fica?",
      correct: "0 figurinhas",
      distractors: ["1 figurinha", "8 figurinhas", "16 figurinhas"],
      explanation: "8 - 8 = 0."
    }
  ],
  MA15: [
    {
      statement: "Um fazendeiro colheu 14 laranjas pela manh\xE3 e 12 laranjas \xE0 tarde. Quantas colheu no total?",
      correct: "26 laranjas",
      distractors: ["24 laranjas", "28 laranjas", "22 laranjas"],
      explanation: "14 + 12 = 26."
    },
    {
      statement: "Na biblioteca havia 20 livros na prateleira e foram colocados mais 15 livros. Quantos h\xE1 agora?",
      correct: "35 livros",
      distractors: ["30 livros", "40 livros", "25 livros"],
      explanation: "20 + 15 = 35."
    },
    {
      statement: "Lucas economizou 25 reais em janeiro e 30 reais em fevereiro. Qual \xE9 o valor total economizado?",
      correct: "55 reais",
      distractors: ["50 reais", "60 reais", "45 reais"],
      explanation: "25 + 30 = 55."
    }
  ],
  MA23: [
    {
      statement: "Quanto \xE9 3 x 4 (ou 3 grupos de 4)?",
      correct: "12",
      distractors: ["7", "10", "14"],
      explanation: "3 x 4 = 4 + 4 + 4 = 12."
    },
    {
      statement: "Mariana comprou 5 pacotes com 2 figurinhas cada. Quantas figurinhas comprou ao todo?",
      correct: "10 figurinhas",
      distractors: ["7 figurinhas", "8 figurinhas", "12 figurinhas"],
      explanation: "5 x 2 = 10."
    },
    {
      statement: "Quanto \xE9 6 x 2?",
      correct: "12",
      distractors: ["8", "14", "16"],
      explanation: "6 x 2 = 12."
    }
  ],
  MA26: [
    {
      statement: "Dividindo 12 balas igualmente entre 3 crian\xE7as, quantas balas cada crian\xE7a receber\xE1?",
      correct: "4 balas cada",
      distractors: ["3 balas cada", "5 balas cada", "6 balas cada"],
      explanation: "12 \xF7 3 = 4 balas."
    },
    {
      statement: "Quanto \xE9 15 dividido por 3?",
      correct: "5",
      distractors: ["4", "6", "3"],
      explanation: "15 \xF7 3 = 5, pois 5 x 3 = 15."
    },
    {
      statement: "Se voc\xEA tem 20 l\xE1pis e quer guardar igualmente em 4 estojos, quantos cabem em cada estojo?",
      correct: "5 l\xE1pis",
      distractors: ["4 l\xE1pis", "6 l\xE1pis", "10 l\xE1pis"],
      explanation: "20 \xF7 4 = 5."
    }
  ],
  // --- REDAÇÃO ---
  E1: [
    {
      statement: "Qual das palavras abaixo est\xE1 escrita com a grafia correta da l\xEDngua portuguesa?",
      correct: "P\xC1SSARO",
      distractors: ["P\xC1SARO", "P\xC1\xC7ARO", "P\xC1ZARO"],
      explanation: '"P\xE1ssaro" grafia-se com d\xEDgrafo SS entre vogais para som de /s/.'
    },
    {
      statement: "Qual \xE9 a forma correta da palavra que indica o animal que mia?",
      correct: "GATO",
      distractors: ["JATO", "CATO", "GHATO"],
      explanation: '"Gato" escreve-se com G.'
    },
    {
      statement: "Como se escreve corretamente o nome do objeto usado para apagar o l\xE1pis?",
      correct: "BORRACHA",
      distractors: ["BORAXA", "BURRACHA", "BORRAXA"],
      explanation: '"Borracha" escreve-se com RR e CH.'
    }
  ],
  E5: [
    {
      statement: "Qual das op\xE7\xF5es forma uma FRASE COMPLETA e com sentido claro?",
      correct: "Os alunos leram um livro interessante na biblioteca.",
      distractors: [
        "Na biblioteca livro interessante ontem muito.",
        "Os leram alunos quando mas.",
        "Biblioteca livro leram."
      ],
      explanation: "A frase possui sujeito, predicado e complementos articulados com sentido pleno."
    },
    {
      statement: "Em qual frase o verbo concorda corretamente com o sujeito?",
      correct: "As crian\xE7as brincam no p\xE1tio.",
      distractors: [
        "As crian\xE7as brinca no p\xE1tio.",
        "A crian\xE7a brincam no p\xE1tio.",
        "Eles brincou no p\xE1tio."
      ],
      explanation: "Sujeito plural (as crian\xE7as) concorda com verbo no plural (brincam)."
    }
  ],
  E18: [
    {
      statement: "Qual sinal de pontua\xE7\xE3o deve ser colocado no final de uma PERGUNTA?",
      correct: "Ponto de interroga\xE7\xE3o (?)",
      distractors: ["Ponto final (.)", "Ponto de exclama\xE7\xE3o (!)", "V\xEDrgula (,)"],
      explanation: "O ponto de interroga\xE7\xE3o indica entona\xE7\xE3o e finalidade interrogativa."
    },
    {
      statement: "Para demonstrar SURPRESA ou ENTUSIASMO em uma frase, usamos:",
      correct: "Ponto de exclama\xE7\xE3o (!)",
      distractors: ["Ponto de interroga\xE7\xE3o (?)", "Dois pontos (:)", "Ponto e v\xEDrgula (;)"],
      explanation: "O ponto de exclama\xE7\xE3o exprime espanto, emo\xE7\xE3o, ordem ou alegria."
    }
  ],
  // --- INGLÊS ---
  IL2: [
    {
      statement: 'How do you say "BOM DIA" in English?',
      correct: "Good morning",
      distractors: ["Good night", "Goodbye", "Good afternoon"],
      explanation: '"Good morning" significa "bom dia" em ingl\xEAs.'
    },
    {
      statement: "Which color is the sky on a sunny day in English?",
      correct: "Blue",
      distractors: ["Red", "Green", "Yellow"],
      explanation: '"Blue" \xE9 a cor azul.'
    },
    {
      statement: 'What animal is "CAT" in Portuguese?',
      correct: "Gato",
      distractors: ["Cachorro", "P\xE1ssaro", "Peixe"],
      explanation: '"Cat" traduz-se como gato.'
    }
  ],
  // --- DESCOBERTA ---
  D1: [
    {
      statement: "Qual dos seguintes elementos \xE9 um SER VIVO?",
      correct: "Uma planta de girassol",
      distractors: ["Uma pedra", "A \xE1gua da chuva", "Um peda\xE7o de pl\xE1stico"],
      explanation: "Plantas nascem, crescem, reproduzem-se e necessitam de nutrientes, sendo seres vivos."
    },
    {
      statement: "De que as plantas necessitam para realizar fotoss\xEDntese e produzir alimento?",
      correct: "Luz do sol, \xE1gua e g\xE1s carb\xF4nico",
      distractors: ["Apenas de escurid\xE3o total", "Somente de suco e sal", "Apenas de vento forte"],
      explanation: "A fotoss\xEDntese requer luz solar, \xE1gua e di\xF3xido de carbono."
    }
  ],
  // --- HABILIDADES PARA A VIDA ---
  H1: [
    {
      statement: "Quando algu\xE9m reconhece que est\xE1 irritado e decide respirar fundo antes de falar, est\xE1 praticando:",
      correct: "Autoconhecimento e autorregula\xE7\xE3o emocional",
      distractors: [
        "Falta de coragem para discutir",
        "Desinteresse total pelos amigos",
        "Fraqueza emocional"
      ],
      explanation: "Identificar a pr\xF3pria emo\xE7\xE3o e modular a rea\xE7\xE3o \xE9 a base da autorregula\xE7\xE3o socioemocional."
    },
    {
      statement: "O que significa ter EMPATIA em uma conviv\xEAncia escolar?",
      correct: "Colocar-se no lugar do colega e buscar compreender seus sentimentos",
      distractors: [
        "Concordar sempre com tudo sem pensar",
        "Fazer piada quando algu\xE9m erra",
        "Ignorar quando algu\xE9m precisa de ajuda"
      ],
      explanation: "Empatia \xE9 a capacidade de acolher e compreender a perspectiva e sentimentos alheios."
    }
  ]
};
function generateDynamicQuestion(skillCode, variantIndex) {
  const node = ATIVA_COMPETENCY_TREE.find((n) => n.code === skillCode);
  const track = node?.track || "Leitura";
  const level = node?.level || "Desbravador";
  const name = node?.name || skillCode;
  const objective = node?.objective || "Desenvolvimento pedag\xF3gico da habilidade";
  let statement = "";
  let correct = "";
  let distractors = [];
  let explanation = "";
  if (track === "Matem\xE1tica") {
    const n1 = 3 + variantIndex * 7 % 20;
    const n2 = 2 + variantIndex * 5 % 15;
    const sum = n1 + n2;
    const prod = n1 * n2;
    const diff = Math.max(n1, n2) - Math.min(n1, n2);
    if (variantIndex % 3 === 0) {
      statement = `Desafio de ${name} (${skillCode}): Em uma atividade pr\xE1tica, foram reunidos ${n1} materiais na primeira etapa e ${n2} na segunda etapa. Quantos materiais foram reunidos no total?`;
      correct = `${sum} materiais`;
      distractors = [`${sum - 2} materiais`, `${sum + 3} materiais`, `${sum + 10} materiais`];
      explanation = `Somando as duas etapas: ${n1} + ${n2} = ${sum}.`;
    } else if (variantIndex % 3 === 1) {
      const top = Math.max(n1, n2) + 5;
      const sub = Math.min(n1, n2);
      const rest = top - sub;
      statement = `Situa\xE7\xE3o-problema de ${name} (${skillCode}): Um grupo dispunha de ${top} itens e utilizou ${sub} para montar um projeto. Quantos itens restaram?`;
      correct = `${rest} itens`;
      distractors = [`${rest + 2} itens`, `${rest - 1} itens`, `${top + sub} itens`];
      explanation = `Subtraindo a quantidade utilizada: ${top} - ${sub} = ${rest}.`;
    } else {
      statement = `Aplica\xE7\xE3o de ${name} (${skillCode}): Se organizarmos ${n1} grupos com ${n2} elementos cada, quantos elementos teremos ao todo?`;
      correct = `${prod} elementos`;
      distractors = [`${prod + n1} elementos`, `${prod - 2} elementos`, `${n1 + n2} elementos`];
      explanation = `Multiplica\xE7\xE3o dos grupos: ${n1} x ${n2} = ${prod}.`;
    }
  } else if (track === "Leitura" || track === "Reda\xE7\xE3o") {
    const contexts = [
      "ao ler uma not\xEDcia informativa",
      "na interpreta\xE7\xE3o de um poema ilustrado",
      "durante a leitura de um conto com di\xE1logos",
      "ao analisar um bilhete deixado pelo professor",
      "ao investigar um texto de divulga\xE7\xE3o cient\xEDfica"
    ];
    const ctx = contexts[variantIndex % contexts.length];
    if (variantIndex % 2 === 0) {
      statement = `Avalia\xE7\xE3o da compet\xEAncia ${skillCode} (${name}) ${ctx}: Considerando o objetivo "${objective}", qual alternativa representa a aplica\xE7\xE3o aut\xF4noma e correta deste conhecimento?`;
      correct = `Identificar e aplicar com clareza o objetivo de "${objective}" no contexto apresentado.`;
      distractors = [
        `Desconsiderar as evid\xEAncias textuais e responder por suposi\xE7\xE3o sem leitura pr\xE9via.`,
        `Confundir elementos secund\xE1rios com a informa\xE7\xE3o principal solicitada.`,
        `Copiar trechos aleat\xF3rios sem estabelecer conex\xE3o de sentido com a quest\xE3o.`
      ];
      explanation = `O dom\xEDnio da compet\xEAncia ${skillCode} requer an\xE1lise contextualizada orientada por: ${objective}.`;
    } else {
      statement = `Desafio de fixa\xE7\xE3o em ${name} (${skillCode}): Ao vivenciar uma atividade pr\xE1tica na Trilha de ${track}, como o estudante mobiliza com sucesso esta habilidade?`;
      correct = `Demonstrando compreens\xE3o clara dos conceitos e autonomia na resolu\xE7\xE3o da proposta.`;
      distractors = [
        `Dependendo de instru\xE7\xF5es prontas sem refletir sobre o significado do texto.`,
        `Ignorando as conven\xE7\xF5es da linguagem e as pistas contextuais.`,
        `Respondendo de forma apressada sem verificar a coer\xEAncia das ideias.`
      ];
      explanation = `A resposta reflete o dom\xEDnio cognitivo esperado para a compet\xEAncia ${skillCode} no n\xEDvel ${level}.`;
    }
  } else {
    statement = `Investiga\xE7\xE3o da compet\xEAncia ${skillCode} - ${name}: Em uma situa\xE7\xE3o real de aprendizagem orientada ao objetivo de "${objective}", qual atitude \xE9 a mais assertiva?`;
    correct = `Aplicar a estrat\xE9gia correspondente com reflex\xE3o, autonomia e fundamenta\xE7\xE3o pr\xE1tica.`;
    distractors = [
      `Agir de maneira impulsiva sem planejar os passos da atividade.`,
      `Esperar que outro colega execute a tarefa sem sua participa\xE7\xE3o.`,
      `Abandonar o desafio ao encontrar o primeiro obst\xE1culo.`
    ];
    explanation = `O objetivo da compet\xEAncia ${skillCode} \xE9 desenvolver autonomia e compet\xEAncia pr\xE1tica em: ${objective}.`;
  }
  const allChoices = shuffle([
    { isCorrect: true, text: correct },
    { isCorrect: false, text: distractors[0] },
    { isCorrect: false, text: distractors[1] },
    { isCorrect: false, text: distractors[2] }
  ]);
  const letters = ["a", "b", "c", "d"];
  const options = allChoices.map((c, i) => ({
    id: letters[i],
    text: c.text
  }));
  const correctOption = options.find((_, i) => allChoices[i].isCorrect)?.id || "a";
  return {
    id: `q-${skillCode.toLowerCase()}-gen-${variantIndex}-${Date.now().toString(36)}`,
    skill_code: skillCode,
    skill_name: name,
    track,
    level,
    statement,
    options,
    correct_option_id: correctOption,
    explanation
  };
}
function getTrackSpecificPool(skillCode) {
  const pool = TRACK_SPECIFIC_POOLS[skillCode];
  if (!pool || pool.length === 0) return [];
  const node = ATIVA_COMPETENCY_TREE.find((n) => n.code === skillCode);
  const track = node?.track || "Leitura";
  const level = node?.level || "Desbravador";
  const name = node?.name || skillCode;
  return pool.map((item, idx) => {
    const all = [
      { isCorrect: true, text: item.correct },
      ...item.distractors.map((d) => ({ isCorrect: false, text: d }))
    ];
    const shift = idx % 4;
    const rotated = [...all.slice(shift), ...all.slice(0, shift)];
    const letters = ["a", "b", "c", "d"];
    const options = rotated.map((r, i) => ({ id: letters[i], text: r.text }));
    const correctOptionId = letters[rotated.findIndex((r) => r.isCorrect)] || "a";
    return {
      id: `q-${skillCode.toLowerCase()}-pool-${idx + 1}`,
      skill_code: skillCode,
      skill_name: name,
      track,
      level,
      statement: item.statement,
      options,
      correct_option_id: correctOptionId,
      explanation: item.explanation
    };
  });
}

// src/data/allCompetencyBank.ts
function getOrderedSkillsForTrack(track) {
  const nodes = ATIVA_COMPETENCY_TREE.filter((node) => node.track === track);
  return nodes.map((n) => n.code);
}
function getStartingSkillForStudent(student, track) {
  const orderedSkills = getOrderedSkillsForTrack(track);
  if (!orderedSkills.length) return "L1";
  if (student && student.mastered_skills && student.mastered_skills.length > 0) {
    let highestIdx = -1;
    for (const code of student.mastered_skills) {
      const idx = orderedSkills.indexOf(code);
      if (idx > highestIdx) {
        highestIdx = idx;
      }
    }
    if (highestIdx >= 0) {
      if (highestIdx < orderedSkills.length - 1) {
        return orderedSkills[highestIdx + 1];
      }
      return orderedSkills[highestIdx];
    }
  }
  const age = student?.age || 8;
  const level = student?.current_level || "Desbravador";
  if (track === "Leitura") {
    if (age <= 7 || level === "Desbravador") return "L2";
    if (age === 8) return "L13";
    if (age === 9 || level === "Mochileiro") return "L38";
    if (age === 10 || level === "Navegador") return "L52";
    if (age === 11 || level === "Mergulhador") return "L66";
    if (age === 12 || level === "Alpinista") return "L86";
    if (age === 13 || level === "Aviador") return "L105";
    return "L144";
  }
  if (track === "Matem\xE1tica") {
    if (age <= 7 || level === "Desbravador") return "MA2";
    if (age === 8) return "MA9";
    if (age === 9 || level === "Mochileiro") return "MA15";
    if (age === 10 || level === "Navegador") return "MA34";
    if (age === 11 || level === "Mergulhador") return "MA44";
    if (age === 12 || level === "Alpinista") return "MA53";
    if (age === 13 || level === "Aviador") return "MA71";
    return "MA92";
  }
  if (track === "Reda\xE7\xE3o") {
    if (age <= 8) return "E1";
    if (age <= 9) return "E23";
    if (age <= 10) return "E34";
    if (age <= 12) return "E55";
    return "E72";
  }
  if (track === "Ingl\xEAs") {
    if (age <= 8) return "IL2";
    if (age <= 9) return "IL3";
    return "IR10";
  }
  if (track === "Descoberta") {
    if (age <= 8) return "D1";
    if (age <= 10) return "D6";
    return "D15";
  }
  if (track === "Habilidades para a Vida") {
    if (age <= 7) return "H1";
    if (age <= 8) return "H6";
    if (age <= 9) return "H7";
    if (age <= 10) return "H11";
    if (age <= 11) return "H14";
    if (age <= 12) return "H16";
    return "H21";
  }
  return orderedSkills[0];
}
function varyOptionsForQuestion(q) {
  const correctOpt = q.options.find((o) => o.id === q.correct_option_id) || q.options[0];
  const otherOpts = q.options.filter((o) => o.id !== q.correct_option_id);
  let hash = 0;
  for (let i = 0; i < q.id.length; i++) {
    hash = hash * 31 + q.id.charCodeAt(i) & 2147483647;
  }
  const totalOptions = q.options.length;
  const targetPos = hash % totalOptions;
  const newOptionsList = [];
  let otherIdx = 0;
  for (let i = 0; i < totalOptions; i++) {
    if (i === targetPos) {
      newOptionsList.push({ text: correctOpt.text, isCorrect: true });
    } else {
      newOptionsList.push({ text: otherOpts[otherIdx]?.text || "", isCorrect: false });
      otherIdx++;
    }
  }
  const letters = ["a", "b", "c", "d", "e"];
  const newOptions = newOptionsList.map((item, idx) => ({
    id: letters[idx],
    text: item.text
  }));
  return {
    ...q,
    options: newOptions,
    correct_option_id: letters[targetPos]
  };
}
var RAW_COMPREHENSIVE_QUESTIONS = [
  // ========================== LEITURA ==========================
  // L1
  {
    id: "q-l1-1",
    skill_code: "L1",
    skill_name: "Discrimina\xE7\xE3o Fonol\xF3gica Inicial",
    track: "Leitura",
    level: "Desbravador",
    statement: 'Qual das palavras abaixo come\xE7a com o mesmo som da palavra "BOLA"?',
    options: [
      { id: "a", text: "BONECA" },
      { id: "b", text: "PATO" },
      { id: "c", text: "CASA" },
      { id: "d", text: "GATO" }
    ],
    correct_option_id: "a",
    explanation: '"BONECA" e "BOLA" iniciam com a mesma s\xEDlaba e com o mesmo som fon\xEAmico /b/.'
  },
  {
    id: "q-l1-2",
    skill_code: "L1",
    skill_name: "Discrimina\xE7\xE3o Fonol\xF3gica Inicial",
    track: "Leitura",
    level: "Desbravador",
    statement: 'Descubra a palavra que come\xE7a com o mesmo som de "PIPA":',
    options: [
      { id: "a", text: "BALA" },
      { id: "b", text: "PATO" },
      { id: "c", text: "DADO" },
      { id: "d", text: "MESA" }
    ],
    correct_option_id: "b",
    explanation: '"PIPA" e "PATO" come\xE7am com o fonema /p/.'
  },
  {
    id: "q-l1-3",
    skill_code: "L1",
    skill_name: "Discrimina\xE7\xE3o Fonol\xF3gica Inicial",
    track: "Leitura",
    level: "Desbravador",
    statement: 'Qual palavra come\xE7a com o mesmo som de "TATU"?',
    options: [
      { id: "a", text: "TAPETE" },
      { id: "b", text: "DADO" },
      { id: "c", text: "SAPO" },
      { id: "d", text: "FOCA" }
    ],
    correct_option_id: "a",
    explanation: '"TATU" e "TAPETE" come\xE7am com a s\xEDlaba TA (/t/).'
  },
  // L2
  {
    id: "q-l2-1",
    skill_code: "L2",
    skill_name: "Discrimina\xE7\xE3o de Rimas Finais",
    track: "Leitura",
    level: "Desbravador",
    statement: 'Qual palavra termina com o mesmo som (rima) de "P\xC3O"?',
    options: [
      { id: "a", text: "CH\xC3O" },
      { id: "b", text: "P\xC9" },
      { id: "c", text: "BOLO" },
      { id: "d", text: "SOL" }
    ],
    correct_option_id: "a",
    explanation: '"P\xC3O" e "CH\xC3O" terminam com a mesma termina\xE7\xE3o nasal "-\xC3O".'
  },
  {
    id: "q-l2-2",
    skill_code: "L2",
    skill_name: "Discrimina\xE7\xE3o de Rimas Finais",
    track: "Leitura",
    level: "Desbravador",
    statement: 'Qual das palavras abaixo rima com "FIM"?',
    options: [
      { id: "a", text: "SIM" },
      { id: "b", text: "CASA" },
      { id: "c", text: "GATO" },
      { id: "d", text: "LUA" }
    ],
    correct_option_id: "a",
    explanation: '"FIM" e "SIM" terminam com a sonoridade id\xEAntica "-IM".'
  },
  {
    id: "q-l2-3",
    skill_code: "L2",
    skill_name: "Discrimina\xE7\xE3o de Rimas Finais",
    track: "Leitura",
    level: "Desbravador",
    statement: 'Qual palavra abaixo rima com "CORA\xC7\xC3O"?',
    options: [
      { id: "a", text: "BAL\xC3O" },
      { id: "b", text: "MENINO" },
      { id: "c", text: "FLOR" },
      { id: "d", text: "RIO" }
    ],
    correct_option_id: "a",
    explanation: '"CORA\xC7\xC3O" e "BAL\xC3O" compartilham o som final rimado "-\xC3O".'
  },
  // L3
  {
    id: "q-l3-1",
    skill_code: "L3",
    skill_name: "Reconhecimento de Letras do Alfabeto",
    track: "Leitura",
    level: "Desbravador",
    statement: "Identifique o grupo que cont\xE9m apenas LETRAS do nosso alfabeto:",
    options: [
      { id: "a", text: "B, M, A, T" },
      { id: "b", text: "3, 7, 9, 2" },
      { id: "c", text: "\u2605, \u2663, \u2660, \u2666" },
      { id: "d", text: "@, #, $, %" }
    ],
    correct_option_id: "a",
    explanation: "B, M, A, T s\xE3o s\xEDmbolos gr\xE1ficos alfab\xE9ticos."
  },
  {
    id: "q-l3-2",
    skill_code: "L3",
    skill_name: "Reconhecimento de Letras do Alfabeto",
    track: "Leitura",
    level: "Desbravador",
    statement: "Qual dos seguintes caracteres \xE9 uma letra?",
    options: [
      { id: "a", text: "R" },
      { id: "b", text: "8" },
      { id: "c", text: "?" },
      { id: "d", text: "+" }
    ],
    correct_option_id: "a",
    explanation: '"R" \xE9 uma consoante do alfabeto.'
  },
  {
    id: "q-l3-3",
    skill_code: "L3",
    skill_name: "Reconhecimento de Letras do Alfabeto",
    track: "Leitura",
    level: "Desbravador",
    statement: "Qual das op\xE7\xF5es possui SOMENTE letras mai\xFAsculas?",
    options: [
      { id: "a", text: "G - H - J - K" },
      { id: "b", text: "4 - 5 - 6 - 7" },
      { id: "c", text: "! - ? - . - ," },
      { id: "d", text: "\u25CB - \u25A1 - \u25B3 - \u2606" }
    ],
    correct_option_id: "a",
    explanation: "G, H, J, K s\xE3o letras do alfabeto da L\xEDngua Portuguesa."
  },
  // L4
  {
    id: "q-l4-1",
    skill_code: "L4",
    skill_name: "Reconhecimento das Letras do Pr\xF3prio Nome",
    track: "Leitura",
    level: "Desbravador",
    statement: 'Na palavra "LUCAS", qual \xE9 a primeira letra desse nome?',
    options: [
      { id: "a", text: "Letra L" },
      { id: "b", text: "Letra U" },
      { id: "c", text: "Letra C" },
      { id: "d", text: "Letra S" }
    ],
    correct_option_id: "a",
    explanation: "A letra inicial de Lucas \xE9 o L."
  },
  {
    id: "q-l4-2",
    skill_code: "L4",
    skill_name: "Reconhecimento das Letras do Pr\xF3prio Nome",
    track: "Leitura",
    level: "Desbravador",
    statement: 'Quantas letras formam o nome "MARIA"?',
    options: [
      { id: "a", text: "5 letras" },
      { id: "b", text: "4 letras" },
      { id: "c", text: "6 letras" },
      { id: "d", text: "3 letras" }
    ],
    correct_option_id: "a",
    explanation: "M-A-R-I-A possui exatamente 5 letras."
  },
  // L5
  {
    id: "q-l5-1",
    skill_code: "L5",
    skill_name: "Identifica\xE7\xE3o de Vogais",
    track: "Leitura",
    level: "Desbravador",
    statement: "Qual conjunto \xE9 composto EXCLUSIVAMENTE por vogais?",
    options: [
      { id: "a", text: "A, E, I, O, U" },
      { id: "b", text: "B, C, D, F, G" },
      { id: "c", text: "A, B, C, D, E" },
      { id: "d", text: "M, N, P, T, L" }
    ],
    correct_option_id: "a",
    explanation: "A, E, I, O, U s\xE3o as cinco vogais nucleares da l\xEDngua portuguesa."
  },
  {
    id: "q-l5-2",
    skill_code: "L5",
    skill_name: "Identifica\xE7\xE3o de Vogais",
    track: "Leitura",
    level: "Desbravador",
    statement: 'Na palavra "PIPOCA", quais s\xE3o as vogais presentes?',
    options: [
      { id: "a", text: "I, O, A" },
      { id: "b", text: "P, C" },
      { id: "c", text: "A, E, I" },
      { id: "d", text: "P, P, C" }
    ],
    correct_option_id: "a",
    explanation: 'Em "P-I-P-O-C-A", as vogais s\xE3o I, O e A.'
  },
  // L6
  {
    id: "q-l6-1",
    skill_code: "L6",
    skill_name: "Consoantes Frequentes I",
    track: "Leitura",
    level: "Desbravador",
    statement: "Qual das letras abaixo \xE9 uma CONSOANTE comum (M, N, P, B, T, D, L)?",
    options: [
      { id: "a", text: "M" },
      { id: "b", text: "A" },
      { id: "c", text: "E" },
      { id: "d", text: "O" }
    ],
    correct_option_id: "a",
    explanation: "M \xE9 uma consoante bilabial nasal."
  },
  {
    id: "q-l6-2",
    skill_code: "L6",
    skill_name: "Consoantes Frequentes I",
    track: "Leitura",
    level: "Desbravador",
    statement: 'Qual letra completa corretamente a palavra "_ATO" para formar o animal dom\xE9stico felino?',
    options: [
      { id: "a", text: "G" },
      { id: "b", text: "M" },
      { id: "c", text: "R" },
      { id: "d", text: "P" }
    ],
    correct_option_id: "a",
    explanation: "G + ATO = GATO."
  },
  // L7
  {
    id: "q-l7-1",
    skill_code: "L7",
    skill_name: "Consoantes Frequentes II",
    track: "Leitura",
    level: "Desbravador",
    statement: 'Qual palavra come\xE7a com a consoante "S"?',
    options: [
      { id: "a", text: "SAPATO" },
      { id: "b", text: "BONECA" },
      { id: "c", text: "PETECA" },
      { id: "d", text: "NAVIO" }
    ],
    correct_option_id: "a",
    explanation: "SAPATO inicia com a letra S."
  },
  {
    id: "q-l7-2",
    skill_code: "L7",
    skill_name: "Consoantes Frequentes II",
    track: "Leitura",
    level: "Desbravador",
    statement: 'Identifique a palavra que come\xE7a com a consoante "V":',
    options: [
      { id: "a", text: "VACA" },
      { id: "b", text: "MACA" },
      { id: "c", text: "FACA" },
      { id: "d", text: "JACA" }
    ],
    correct_option_id: "a",
    explanation: "VACA inicia com a consoante V."
  },
  // L9
  {
    id: "q-l9-1",
    skill_code: "L9",
    skill_name: "Rela\xE7\xE3o Grafema/Fonema: Vogais",
    track: "Leitura",
    level: "Desbravador",
    statement: 'Qual som voc\xE1lico voc\xEA ouve no in\xEDcio da palavra "URSO"?',
    options: [
      { id: "a", text: "Som da letra U" },
      { id: "b", text: "Som da letra A" },
      { id: "c", text: "Som da letra O" },
      { id: "d", text: "Som da letra E" }
    ],
    correct_option_id: "a",
    explanation: '"URSO" come\xE7a com a vogal U.'
  },
  {
    id: "q-l9-2",
    skill_code: "L9",
    skill_name: "Rela\xE7\xE3o Grafema/Fonema: Vogais",
    track: "Leitura",
    level: "Desbravador",
    statement: 'Em "ESCOLA", qual \xE9 o fonema da primeira letra?',
    options: [
      { id: "a", text: "Vogal E" },
      { id: "b", text: "Vogal I" },
      { id: "c", text: "Vogal U" },
      { id: "d", text: "Vogal A" }
    ],
    correct_option_id: "a",
    explanation: '"ESCOLA" inicia com a vogal E.'
  },
  // L10
  {
    id: "q-l10-1",
    skill_code: "L10",
    skill_name: "Rela\xE7\xE3o Grafema/Fonema: Consoantes I",
    track: "Leitura",
    level: "Desbravador",
    statement: 'Qual letra representa o som inicial de "DADO"?',
    options: [
      { id: "a", text: "D" },
      { id: "b", text: "B" },
      { id: "c", text: "P" },
      { id: "d", text: "T" }
    ],
    correct_option_id: "a",
    explanation: "A consoante D faz o fonema /d/."
  },
  {
    id: "q-l10-2",
    skill_code: "L10",
    skill_name: "Rela\xE7\xE3o Grafema/Fonema: Consoantes I",
    track: "Leitura",
    level: "Desbravador",
    statement: 'Qual letra faz o som inicial de "NAVIO"?',
    options: [
      { id: "a", text: "N" },
      { id: "b", text: "M" },
      { id: "c", text: "V" },
      { id: "d", text: "L" }
    ],
    correct_option_id: "a",
    explanation: "NAVIO come\xE7a com a letra N."
  },
  // L13
  {
    id: "q-l13-1",
    skill_code: "L13",
    skill_name: "Composi\xE7\xE3o Sil\xE1bica Can\xF4nica",
    track: "Leitura",
    level: "Desbravador",
    statement: 'Juntando as s\xEDlabas "BO" e "LO", qual palavra n\xF3s formamos?',
    options: [
      { id: "a", text: "BOLO" },
      { id: "b", text: "LAMA" },
      { id: "c", text: "BOCA" },
      { id: "d", text: "LOBO" }
    ],
    correct_option_id: "a",
    explanation: '"BO" + "LO" = BOLO.'
  },
  {
    id: "q-l13-2",
    skill_code: "L13",
    skill_name: "Composi\xE7\xE3o Sil\xE1bica Can\xF4nica",
    track: "Leitura",
    level: "Desbravador",
    statement: 'Juntando as s\xEDlabas "PA" e "TO", qual palavra \xE9 formada?',
    options: [
      { id: "a", text: "PATO" },
      { id: "b", text: "BATO" },
      { id: "c", text: "SAPO" },
      { id: "d", text: "TETO" }
    ],
    correct_option_id: "a",
    explanation: '"PA" + "TO" = PATO.'
  },
  {
    id: "q-l13-3",
    skill_code: "L13",
    skill_name: "Composi\xE7\xE3o Sil\xE1bica Can\xF4nica",
    track: "Leitura",
    level: "Desbravador",
    statement: 'Juntando "CA" + "SA", qual palavra formamos?',
    options: [
      { id: "a", text: "CASA" },
      { id: "b", text: "COLA" },
      { id: "c", text: "SACA" },
      { id: "d", text: "CAPA" }
    ],
    correct_option_id: "a",
    explanation: '"CA" + "SA" = CASA.'
  },
  // L26
  {
    id: "q-l26-1",
    skill_code: "L26",
    skill_name: "Identifica\xE7\xE3o de Personagem Principal",
    track: "Leitura",
    level: "Desbravador",
    statement: 'No texto: "O coelhinho Zez\xE9 pulava alegre na grama e encontrou uma cenoura." Quem \xE9 o personagem principal?',
    options: [
      { id: "a", text: "O coelhinho Zez\xE9" },
      { id: "b", text: "A grama" },
      { id: "c", text: "A \xE1rvore" },
      { id: "d", text: "O fazendeiro" }
    ],
    correct_option_id: "a",
    explanation: "O texto foca nas a\xE7\xF5es do coelhinho Zez\xE9."
  },
  {
    id: "q-l26-2",
    skill_code: "L26",
    skill_name: "Identifica\xE7\xE3o de Personagem Principal",
    track: "Leitura",
    level: "Desbravador",
    statement: '"A gatinha Mimi subiu no telhado e miou para a lua." Quem pratica as a\xE7\xF5es centrais do texto?',
    options: [
      { id: "a", text: "A gatinha Mimi" },
      { id: "b", text: "A lua" },
      { id: "c", text: "O telhado" },
      { id: "d", text: "A janela" }
    ],
    correct_option_id: "a",
    explanation: "A personagem principal que realiza as a\xE7\xF5es \xE9 a gatinha Mimi."
  },
  // L27
  {
    id: "q-l27-1",
    skill_code: "L27",
    skill_name: "Identifica\xE7\xE3o de Assunto Principal",
    track: "Leitura",
    level: "Desbravador",
    statement: '"Lavar as m\xE3os antes das refei\xE7\xF5es evita doen\xE7as e nos mant\xE9m com boa sa\xFAde." Qual \xE9 o assunto principal deste aviso?',
    options: [
      { id: "a", text: "A import\xE2ncia da higiene das m\xE3os" },
      { id: "b", text: "O pre\xE7o do sabonete" },
      { id: "c", text: "Tipos de alimentos no prato" },
      { id: "d", text: "A hora do recreio" }
    ],
    correct_option_id: "a",
    explanation: "A ideia central \xE9 a necessidade e o benef\xEDcio de lavar as m\xE3os."
  },
  {
    id: "q-l27-2",
    skill_code: "L27",
    skill_name: "Identifica\xE7\xE3o de Assunto Principal",
    track: "Leitura",
    level: "Desbravador",
    statement: '"Economizar \xE1gua ao escovar os dentes protege o planeta." Qual o tema central da frase?',
    options: [
      { id: "a", text: "Preserva\xE7\xE3o da \xE1gua" },
      { id: "b", text: "Comprar pasta de dente" },
      { id: "c", text: "O tamanho da torneira" },
      { id: "d", text: "A cor da toalha" }
    ],
    correct_option_id: "a",
    explanation: "O tema principal \xE9 o uso consciente e a preserva\xE7\xE3o da \xE1gua."
  },
  // L34
  {
    id: "q-l34-1",
    skill_code: "L34",
    skill_name: "Sin\xF4nimos e Prefixo de Nega\xE7\xE3o",
    track: "Leitura",
    level: "Desbravador",
    statement: 'Qual \xE9 o ant\xF4nimo da palavra "POSS\xCDVEL" formado pelo prefixo de nega\xE7\xE3o?',
    options: [
      { id: "a", text: "IMPOSS\xCDVEL" },
      { id: "b", text: "DESPOSS\xCDVEL" },
      { id: "c", text: "FAC\xCDLIMO" },
      { id: "d", text: "POSSIVELMENTE" }
    ],
    correct_option_id: "a",
    explanation: 'O prefixo im- antes de p forma a nega\xE7\xE3o "imposs\xEDvel".'
  },
  {
    id: "q-l34-2",
    skill_code: "L34",
    skill_name: "Sin\xF4nimos e Prefixo de Nega\xE7\xE3o",
    track: "Leitura",
    level: "Desbravador",
    statement: 'Qual palavra tem o mesmo significado (sin\xF4nimo) de "ALEGRE"?',
    options: [
      { id: "a", text: "FELIZ" },
      { id: "b", text: "TRISTE" },
      { id: "c", text: "BRAVO" },
      { id: "d", text: "CANSADO" }
    ],
    correct_option_id: "a",
    explanation: "Alegre e feliz s\xE3o voc\xE1bulos sin\xF4nimos."
  },
  // L37
  {
    id: "q-l37-1",
    skill_code: "L37",
    skill_name: "Leitura com Autonomia no N\xEDvel Desbravador",
    track: "Leitura",
    level: "Desbravador",
    statement: 'Na placa: "SIL\xCANCIO: HOSPITAL EM FRENTE". O que as pessoas devem fazer naquele local?',
    options: [
      { id: "a", text: "Evitar fazer barulho" },
      { id: "b", text: "Correr depressa" },
      { id: "c", text: "Ligar o som alto" },
      { id: "d", text: "Buzinar forte" }
    ],
    correct_option_id: "a",
    explanation: "A palavra SIL\xCANCIO indica instru\xE7\xE3o direta de manter a calma e n\xE3o fazer barulho."
  },
  {
    id: "q-l37-2",
    skill_code: "L37",
    skill_name: "Leitura com Autonomia no N\xEDvel Desbravador",
    track: "Leitura",
    level: "Desbravador",
    statement: 'No bilhete: "Mam\xE3e, fui \xE0 casa do vov\xF4 e volto \xE0s 17h. Beijos, Lucas." A que horas Lucas volta?',
    options: [
      { id: "a", text: "\xC0s 17h" },
      { id: "b", text: "\xC0s 12h" },
      { id: "c", text: "Amanh\xE3 de manh\xE3" },
      { id: "d", text: "\xC0 noite" }
    ],
    correct_option_id: "a",
    explanation: "A informa\xE7\xE3o expl\xEDcita no bilhete indica o hor\xE1rio exato: 17h."
  },
  // L38
  {
    id: "q-l38-1",
    skill_code: "L38",
    skill_name: "Classifica\xE7\xE3o Sil\xE1bica",
    track: "Leitura",
    level: "Mochileiro",
    statement: 'A palavra "BORBOLETA" possui quantas s\xEDlabas?',
    options: [
      { id: "a", text: "4 s\xEDlabas (Poliss\xEDlaba)" },
      { id: "b", text: "2 s\xEDlabas (Diss\xEDlaba)" },
      { id: "c", text: "3 s\xEDlabas (Triss\xEDlaba)" },
      { id: "d", text: "1 s\xEDlaba (Monoss\xEDlaba)" }
    ],
    correct_option_id: "a",
    explanation: "BOR-BO-LE-TA tem 4 partes sonoras, sendo poliss\xEDlaba."
  },
  {
    id: "q-l38-2",
    skill_code: "L38",
    skill_name: "Classifica\xE7\xE3o Sil\xE1bica",
    track: "Leitura",
    level: "Mochileiro",
    statement: 'A palavra "SOL" \xE9 classificada como:',
    options: [
      { id: "a", text: "Monoss\xEDlaba" },
      { id: "b", text: "Diss\xEDlaba" },
      { id: "c", text: "Triss\xEDlaba" },
      { id: "d", text: "Poliss\xEDlaba" }
    ],
    correct_option_id: "a",
    explanation: "Possui apenas 1 emiss\xE3o de voz sil\xE1bica."
  },
  {
    id: "q-l38-3",
    skill_code: "L38",
    skill_name: "Classifica\xE7\xE3o Sil\xE1bica",
    track: "Leitura",
    level: "Mochileiro",
    statement: 'A palavra "ESCOLA" \xE9 classificada como:',
    options: [
      { id: "a", text: "Triss\xEDlaba (3 s\xEDlabas)" },
      { id: "b", text: "Diss\xEDlaba (2 s\xEDlabas)" },
      { id: "c", text: "Monoss\xEDlaba (1 s\xEDlaba)" },
      { id: "d", text: "Poliss\xEDlaba (4+ s\xEDlabas)" }
    ],
    correct_option_id: "a",
    explanation: "ES-CO-LA tem 3 s\xEDlabas: triss\xEDlaba."
  },
  // L39
  {
    id: "q-l39-1",
    skill_code: "L39",
    skill_name: "Classifica\xE7\xE3o da S\xEDlaba T\xF4nica",
    track: "Leitura",
    level: "Mochileiro",
    statement: 'Na palavra "CAF\xC9", a s\xEDlaba mais forte \xE9 a \xFAltima ("F\xC9"). Como ela \xE9 classificada?',
    options: [
      { id: "a", text: "Ox\xEDtona" },
      { id: "b", text: "Parox\xEDtona" },
      { id: "c", text: "Proparox\xEDtona" },
      { id: "d", text: "Monoss\xEDlaba \xE1tona" }
    ],
    correct_option_id: "a",
    explanation: "Quando a \xFAltima s\xEDlaba \xE9 a t\xF4nica, a palavra \xE9 ox\xEDtona."
  },
  {
    id: "q-l39-2",
    skill_code: "L39",
    skill_name: "Classifica\xE7\xE3o da S\xEDlaba T\xF4nica",
    track: "Leitura",
    level: "Mochileiro",
    statement: 'Na palavra "\xC1RVORE", a s\xEDlaba t\xF4nica \xE9 a antepen\xFAltima ("\xC1R"). Ela \xE9 uma palavra:',
    options: [
      { id: "a", text: "Proparox\xEDtona" },
      { id: "b", text: "Ox\xEDtona" },
      { id: "c", text: "Parox\xEDtona" },
      { id: "d", text: "Poliss\xEDlaba \xE1tona" }
    ],
    correct_option_id: "a",
    explanation: "Toda palavra com t\xF4nica na antepen\xFAltima s\xEDlaba \xE9 proparox\xEDtona e recebe acento."
  },
  // L41
  {
    id: "q-l41-1",
    skill_code: "L41",
    skill_name: "Identifica\xE7\xE3o de Substantivos",
    track: "Leitura",
    level: "Mochileiro",
    statement: 'Na frase "O cachorro correu no jardim", quais palavras s\xE3o substantivos (nomes)?',
    options: [
      { id: "a", text: "Cachorro e jardim" },
      { id: "b", text: "Correu e no" },
      { id: "c", text: "O e cachorro" },
      { id: "d", text: "Apenas correu" }
    ],
    correct_option_id: "a",
    explanation: "Cachorro (ser) e jardim (lugar) d\xE3o nome e s\xE3o substantivos."
  },
  {
    id: "q-l41-2",
    skill_code: "L41",
    skill_name: "Identifica\xE7\xE3o de Substantivos",
    track: "Leitura",
    level: "Mochileiro",
    statement: "Qual das seguintes palavras nomeia um sentimento (substantivo abstrato)?",
    options: [
      { id: "a", text: "Amizade" },
      { id: "b", text: "Pular" },
      { id: "c", text: "Azul" },
      { id: "d", text: "Rapidamente" }
    ],
    correct_option_id: "a",
    explanation: '"Amizade" \xE9 o substantivo que nomeia o la\xE7o de afeto.'
  },
  // L42
  {
    id: "q-l42-1",
    skill_code: "L42",
    skill_name: "Infer\xEAncia de Significado por Contexto",
    track: "Leitura",
    level: "Mochileiro",
    statement: '"O viajante estava exausto ap\xF3s caminhar 20 quil\xF4metros sob o sol forte." Pelo contexto, o que significa "exausto"?',
    options: [
      { id: "a", text: "Muito cansado" },
      { id: "b", text: "Com muito frio" },
      { id: "c", text: "Muito alegre" },
      { id: "d", text: "Com pressa" }
    ],
    correct_option_id: "a",
    explanation: "Caminhar 20km no sol gera fadiga extrema, logo exausto = muito cansado."
  },
  {
    id: "q-l42-2",
    skill_code: "L42",
    skill_name: "Infer\xEAncia de Significado por Contexto",
    track: "Leitura",
    level: "Mochileiro",
    statement: '"O p\xE1ssaro construiu um ninho min\xFAsculo, menor que uma moeda de dez centavos." O que significa a palavra "min\xFAsculo"?',
    options: [
      { id: "a", text: "Muito pequeno" },
      { id: "b", text: "Gigantesco" },
      { id: "c", text: "Colorido" },
      { id: "d", text: "Perigoso" }
    ],
    correct_option_id: "a",
    explanation: "Comparar com uma moeda de dez centavos evidencia que \xE9 muito pequeno."
  },
  // L45
  {
    id: "q-l45-1",
    skill_code: "L45",
    skill_name: "Textos Instrucionais e Injuntivos",
    track: "Leitura",
    level: "Mochileiro",
    statement: "Em uma receita de bolo, qual parte serve para orientar o passo a passo de como fazer?",
    options: [
      { id: "a", text: "Modo de Preparo" },
      { id: "b", text: "Ingredientes" },
      { id: "c", text: "T\xEDtulo da receita" },
      { id: "d", text: "Rendimento das por\xE7\xF5es" }
    ],
    correct_option_id: "a",
    explanation: "O Modo de Preparo traz as a\xE7\xF5es injuntivas (misture, asse, bata)."
  },
  {
    id: "q-l45-2",
    skill_code: "L45",
    skill_name: "Textos Instrucionais e Injuntivos",
    track: "Leitura",
    level: "Mochileiro",
    statement: "Qual g\xEAnero textual tem a finalidade principal de ensinar as regras de um jogo de tabuleiro?",
    options: [
      { id: "a", text: "Manual de Instru\xE7\xF5es / Regras de Jogo" },
      { id: "b", text: "Poema l\xEDrico" },
      { id: "c", text: "Conto de fadas" },
      { id: "d", text: "Not\xEDcia de jornal" }
    ],
    correct_option_id: "a",
    explanation: "O manual ou regra tem fun\xE7\xE3o instrucional direta."
  },
  // L49
  {
    id: "q-l49-1",
    skill_code: "L49",
    skill_name: "Leitura Aut\xF4noma de N\xEDvel Mochileiro",
    track: "Leitura",
    level: "Mochileiro",
    statement: '"Promo\xE7\xE3o de Livros: Na compra de 2 livros infantis, ganhe um marcador de p\xE1ginas ilustrado. V\xE1lido at\xE9 sexta-feira." O que o cliente ganha de brinde?',
    options: [
      { id: "a", text: "Um marcador de p\xE1ginas ilustrado" },
      { id: "b", text: "Dois cadernos de desenho" },
      { id: "c", text: "Um estojo de canetinhas" },
      { id: "d", text: "Um terceiro livro de gra\xE7a" }
    ],
    correct_option_id: "a",
    explanation: "O texto explicita: ganhe um marcador de p\xE1ginas ilustrado."
  },
  {
    id: "q-l49-2",
    skill_code: "L49",
    skill_name: "Leitura Aut\xF4noma de N\xEDvel Mochileiro",
    track: "Leitura",
    level: "Mochileiro",
    statement: "At\xE9 quando a promo\xE7\xE3o do an\xFAncio \xE9 v\xE1lida?",
    options: [
      { id: "a", text: "At\xE9 sexta-feira" },
      { id: "b", text: "Durante todo o m\xEAs" },
      { id: "c", text: "Apenas no domingo" },
      { id: "d", text: "At\xE9 o final do ano" }
    ],
    correct_option_id: "a",
    explanation: 'A informa\xE7\xE3o expl\xEDcita afirma: "V\xE1lido at\xE9 sexta-feira".'
  },
  // L52
  {
    id: "q-l52-1",
    skill_code: "L52",
    skill_name: "Rela\xE7\xF5es Coesivas Impl\xEDcitas",
    track: "Leitura",
    level: "Navegador",
    statement: '"Mariana comprou uma bicicleta nova. Ela passeia no parque todas as manh\xE3s." A palavra "Ela" substitui qual termo?',
    options: [
      { id: "a", text: "Mariana" },
      { id: "b", text: "A bicicleta" },
      { id: "c", text: "A manh\xE3" },
      { id: "d", text: "O parque" }
    ],
    correct_option_id: "a",
    explanation: '"Ela" \xE9 pronome que retoma anaforicamente Mariana para evitar repeti\xE7\xE3o.'
  },
  {
    id: "q-l52-2",
    skill_code: "L52",
    skill_name: "Rela\xE7\xF5es Coesivas Impl\xEDcitas",
    track: "Leitura",
    level: "Navegador",
    statement: '"Os cientistas descobriram um novo planeta. O corpo celeste possui atmosfera parecida com a Terra." O termo "O corpo celeste" refere-se a:',
    options: [
      { id: "a", text: "Ao novo planeta descoberto" },
      { id: "b", text: "Aos cientistas" },
      { id: "c", text: "Ao telesc\xF3pio" },
      { id: "d", text: "Ao laborat\xF3rio" }
    ],
    correct_option_id: "a",
    explanation: "Express\xE3o sin\xF4nima coesiva para retomar o planeta."
  },
  // L62
  {
    id: "q-l62-1",
    skill_code: "L62",
    skill_name: "Distin\xE7\xE3o entre Fato e Opini\xE3o",
    track: "Leitura",
    level: "Navegador",
    statement: "Qual das alternativas expressa uma OPINI\xC3O e n\xE3o um fato comprov\xE1vel?",
    options: [
      { id: "a", text: "O sorvete de baunilha \xE9 o mais saboroso de todos." },
      { id: "b", text: "A \xE1gua congela a zero graus Celsius." },
      { id: "c", text: "O Brasil \xE9 um pa\xEDs da Am\xE9rica do Sul." },
      { id: "d", text: "Um tri\xE2ngulo possui tr\xEAs lados." }
    ],
    correct_option_id: "a",
    explanation: "A prefer\xEAncia por sabor \xE9 subjetiva (opini\xE3o/ju\xEDzo de valor)."
  },
  {
    id: "q-l62-2",
    skill_code: "L62",
    skill_name: "Distin\xE7\xE3o entre Fato e Opini\xE3o",
    track: "Leitura",
    level: "Navegador",
    statement: "Qual frase cont\xE9m estritamente um FATO objetivo?",
    options: [
      { id: "a", text: "A Terra orbita ao redor do Sol." },
      { id: "b", text: "A aula de hist\xF3ria foi chata." },
      { id: "c", text: "Aquele filme \xE9 o melhor j\xE1 feito." },
      { id: "d", text: "O inverno \xE9 a esta\xE7\xE3o mais bonita." }
    ],
    correct_option_id: "a",
    explanation: "A transla\xE7\xE3o da Terra ao redor do Sol \xE9 um fato cient\xEDfico mensur\xE1vel."
  },
  // L66
  {
    id: "q-l66-1",
    skill_code: "L66",
    skill_name: "Estrutura Narrativa Ficcionais",
    track: "Leitura",
    level: "Mergulhador",
    statement: "Em uma narrativa ficcional, o ponto de maior tens\xE3o ou suspense da hist\xF3ria \xE9 chamado de:",
    options: [
      { id: "a", text: "Cl\xEDmax" },
      { id: "b", text: "Introdu\xE7\xE3o" },
      { id: "c", text: "Desfecho" },
      { id: "d", text: "Ep\xEDlogo" }
    ],
    correct_option_id: "a",
    explanation: "O cl\xEDmax \xE9 o momento culminante do conflito dram\xE1tico."
  },
  {
    id: "q-l66-2",
    skill_code: "L66",
    skill_name: "Estrutura Narrativa Ficcionais",
    track: "Leitura",
    level: "Mergulhador",
    statement: 'Quando um narrador relata a hist\xF3ria em primeira pessoa ("Eu caminhei pela floresta"), dizemos que \xE9:',
    options: [
      { id: "a", text: "Narrador-personagem" },
      { id: "b", text: "Narrador-observador neutro" },
      { id: "c", text: "Narrador-onisciente" },
      { id: "d", text: "Leitor participativo" }
    ],
    correct_option_id: "a",
    explanation: "Narrador-personagem participa ativamente dos acontecimentos da trama."
  },
  // L76
  {
    id: "q-l76-1",
    skill_code: "L76",
    skill_name: "Compara\xE7\xE3o de Fontes e M\xEDdias",
    track: "Leitura",
    level: "Mergulhador",
    statement: "Ao pesquisar uma not\xEDcia na internet, qual crit\xE9rio garante maior confiabilidade \xE0s informa\xE7\xF5es?",
    options: [
      { id: "a", text: "Verificar se ve\xEDculos reconhecidos e fontes prim\xE1rias confirmam o dado" },
      { id: "b", text: "A quantidade de letras mai\xFAsculas e exclama\xE7\xF5es no t\xEDtulo" },
      { id: "c", text: "Se a postagem promete cura m\xE1gica ou dinheiro f\xE1cil" },
      { id: "d", text: "Apenas se foi encaminhada muitas vezes no aplicativo de mensagem" }
    ],
    correct_option_id: "a",
    explanation: "A checagem cruzada em ve\xEDculos confi\xE1veis e fontes prim\xE1rias assegura veracidade."
  },
  {
    id: "q-l76-2",
    skill_code: "L76",
    skill_name: "Compara\xE7\xE3o de Fontes e M\xEDdias",
    track: "Leitura",
    level: "Mergulhador",
    statement: "Duas mat\xE9rias noticiam o mesmo temporal: uma foca nos preju\xEDzos dos comerciantes e outra na atua\xE7\xE3o dos bombeiros. O que isso demonstra?",
    options: [
      { id: "a", text: "Que diferentes m\xEDdias podem escolher \xE2ngulos distintos para cobrir um mesmo evento" },
      { id: "b", text: "Que uma das mat\xE9rias \xE9 falsa com certeza" },
      { id: "c", text: "Que o temporal n\xE3o aconteceu" },
      { id: "d", text: "Que not\xEDcias n\xE3o possuem relev\xE2ncia p\xFAblica" }
    ],
    correct_option_id: "a",
    explanation: "A linha editorial e o recorte tem\xE1tico variam conforme a proposta informativa."
  },
  // L86
  {
    id: "q-l86-1",
    skill_code: "L86",
    skill_name: "An\xE1lise de Textos Argumentativos",
    track: "Leitura",
    level: "Alpinista",
    statement: "Em um artigo de opini\xE3o, qual \xE9 a fun\xE7\xE3o principal da TESE do autor?",
    options: [
      { id: "a", text: "Apresentar a ideia central ou ponto de vista defendido" },
      { id: "b", text: "Contar uma piada para descontrair o leitor" },
      { id: "c", text: "Descrever a apar\xEAncia f\xEDsica dos personagens" },
      { id: "d", text: "Listar o pre\xE7o dos produtos \xE0 venda" }
    ],
    correct_option_id: "a",
    explanation: "A tese \xE9 a proposi\xE7\xE3o central que os argumentos buscam sustentar."
  },
  {
    id: "q-l86-2",
    skill_code: "L86",
    skill_name: "An\xE1lise de Textos Argumentativos",
    track: "Leitura",
    level: "Alpinista",
    statement: '"Segundo a Organiza\xE7\xE3o Mundial da Sa\xFAde, a pr\xE1tica de atividades f\xEDsicas reduz o estresse." Esse argumento \xE9 sustentado por:',
    options: [
      { id: "a", text: "Argumento de autoridade" },
      { id: "b", text: "Cren\xE7a popular infundada" },
      { id: "c", text: "Intui\xE7\xE3o pessoal do autor" },
      { id: "d", text: "Compara\xE7\xE3o ficcional" }
    ],
    correct_option_id: "a",
    explanation: "Citar uma institui\xE7\xE3o de refer\xEAncia m\xE9dica configura argumento de autoridade."
  },
  // L105
  {
    id: "q-l105-1",
    skill_code: "L105",
    skill_name: "Rela\xE7\xF5es L\xF3gico-Discursivas Avan\xE7adas",
    track: "Leitura",
    level: "Aviador",
    statement: '"Como a chuva foi torrencial durante toda a tarde, o evento na pra\xE7a p\xFAblica teve de ser cancelado." Qual rela\xE7\xE3o a conjun\xE7\xE3o "Como" estabelece?',
    options: [
      { id: "a", text: "Rela\xE7\xE3o de causa" },
      { id: "b", text: "Rela\xE7\xE3o de tempo futuro" },
      { id: "c", text: "Rela\xE7\xE3o de propor\xE7\xE3o inversa" },
      { id: "d", text: "Rela\xE7\xE3o de finalidade" }
    ],
    correct_option_id: "a",
    explanation: "A chuva foi o motivo (causa) determinante do cancelamento."
  },
  {
    id: "q-l105-2",
    skill_code: "L105",
    skill_name: "Rela\xE7\xF5es L\xF3gico-Discursivas Avan\xE7adas",
    track: "Leitura",
    level: "Aviador",
    statement: '"Embora o desafio fosse complexo, os alunos conseguiram montar o prot\xF3tipo com sucesso." O conectivo "Embora" introduz uma ideia de:',
    options: [
      { id: "a", text: "Concess\xE3o (oposi\xE7\xE3o superada)" },
      { id: "b", text: "Conclus\xE3o l\xF3gica simples" },
      { id: "c", text: "Condi\xE7\xE3o necess\xE1ria" },
      { id: "d", text: "Explica\xE7\xE3o causal" }
    ],
    correct_option_id: "a",
    explanation: "Indica uma adversidade que n\xE3o impediu o resultado positivo."
  },
  // L144
  {
    id: "q-l144-1",
    skill_code: "L144",
    skill_name: "Interpreta\xE7\xE3o e Intertextualidade Global",
    track: "Leitura",
    level: "Astronauta",
    statement: 'Quando um poema moderno dialoga diretamente com "A Can\xE7\xE3o do Ex\xEDlio" de Gon\xE7alves Dias ("Minha terra tem palmeiras..."), ocorre:',
    options: [
      { id: "a", text: "Intertextualidade" },
      { id: "b", text: "Mon\xF3logo interior" },
      { id: "c", text: "Pleonasmo vicioso" },
      { id: "d", text: "Alitera\xE7\xE3o fon\xE9tica" }
    ],
    correct_option_id: "a",
    explanation: "A rela\xE7\xE3o de di\xE1logo expl\xEDcito ou impl\xEDcito entre dois textos \xE9 a intertextualidade."
  },
  {
    id: "q-l144-2",
    skill_code: "L144",
    skill_name: "Interpreta\xE7\xE3o e Intertextualidade Global",
    track: "Leitura",
    level: "Astronauta",
    statement: "Em um texto dissertativo denso, qual caracter\xEDstica revela pensamento cr\xEDtico apurado do autor?",
    options: [
      { id: "a", text: "Contra-argumenta\xE7\xE3o consciente ponderando diferentes perspectivas antes da s\xEDntese" },
      { id: "b", text: "Uso de vocabul\xE1rio rebuscado sem nexo tem\xE1tico" },
      { id: "c", text: "Afirma\xE7\xF5es categ\xF3ricas sem respaldo em evid\xEAncias" },
      { id: "d", text: "Ataques pessoais aos opositores da tese" }
    ],
    correct_option_id: "a",
    explanation: "O rigor anal\xEDtico reside em considerar teses contr\xE1rias e refut\xE1-las com dados s\xF3lidos."
  },
  // ========================== MATEMÁTICA ==========================
  // MA1
  {
    id: "q-ma1-1",
    skill_code: "MA1",
    skill_name: "N\xFAmeros no Cotidiano",
    track: "Matem\xE1tica",
    level: "Desbravador",
    statement: "Em qual situa\xE7\xE3o o n\xFAmero \xE9 utilizado para expressar uma ORDEM de chegada?",
    options: [
      { id: "a", text: "1\xBA Lugar no campeonato" },
      { id: "b", text: "O bolo custou 15 reais" },
      { id: "c", text: "Telefone 9876-5432" },
      { id: "d", text: "A jarra tem 2 litros" }
    ],
    correct_option_id: "a",
    explanation: "1\xBA Lugar indica ordem de classifica\xE7\xE3o (n\xFAmero ordinal)."
  },
  {
    id: "q-ma1-2",
    skill_code: "MA1",
    skill_name: "N\xFAmeros no Cotidiano",
    track: "Matem\xE1tica",
    level: "Desbravador",
    statement: "Qual dos seguintes n\xFAmeros funciona como um C\xD3DIGO de identifica\xE7\xE3o pessoal?",
    options: [
      { id: "a", text: "N\xFAmero da carteira de identidade (RG)" },
      { id: "b", text: "Ter 3 irm\xE3os na fam\xEDlia" },
      { id: "c", text: "Chegar em 2\xBA lugar na brincadeira" },
      { id: "d", text: "Pesar 25 quilogramas" }
    ],
    correct_option_id: "a",
    explanation: "O RG \xE9 um c\xF3digo num\xE9rico de identifica\xE7\xE3o civil."
  },
  {
    id: "q-ma1-3",
    skill_code: "MA1",
    skill_name: "N\xFAmeros no Cotidiano",
    track: "Matem\xE1tica",
    level: "Desbravador",
    statement: "Quando contamos quantos l\xE1pis h\xE1 no estojo (1, 2, 3, 4 l\xE1pis), estamos usando o n\xFAmero como:",
    options: [
      { id: "a", text: "Contagem / Cardinalidade" },
      { id: "b", text: "C\xF3digo de barra" },
      { id: "c", text: "Ordem de classifica\xE7\xE3o" },
      { id: "d", text: "Medida de temperatura" }
    ],
    correct_option_id: "a",
    explanation: "Contar elementos de uma cole\xE7\xE3o \xE9 a fun\xE7\xE3o de cardinalidade."
  },
  // MA2
  {
    id: "q-ma2-1",
    skill_code: "MA2",
    skill_name: "Compara\xE7\xE3o de Quantidades (Subitizing)",
    track: "Matem\xE1tica",
    level: "Desbravador",
    statement: "Ao olhar rapidamente para a face de um dado com 3 pontinhos e outra com 6 pontinhos, onde h\xE1 MAIS pontinhos?",
    options: [
      { id: "a", text: "Na face com 6 pontinhos" },
      { id: "b", text: "Na face com 3 pontinhos" },
      { id: "c", text: "Ambas possuem a mesma quantidade" },
      { id: "d", text: "Na face com 1 pontinho" }
    ],
    correct_option_id: "a",
    explanation: "6 \xE9 uma quantidade superior a 3."
  },
  {
    id: "q-ma2-2",
    skill_code: "MA2",
    skill_name: "Compara\xE7\xE3o de Quantidades (Subitizing)",
    track: "Matem\xE1tica",
    level: "Desbravador",
    statement: "Um prato tem 2 ma\xE7\xE3s e outro prato tem 8 ma\xE7\xE3s. Qual prato tem MENOS ma\xE7\xE3s?",
    options: [
      { id: "a", text: "O prato com 2 ma\xE7\xE3s" },
      { id: "b", text: "O prato com 8 ma\xE7\xE3s" },
      { id: "c", text: "Ambos t\xEAm igual" },
      { id: "d", text: "Nenhum dos dois" }
    ],
    correct_option_id: "a",
    explanation: "2 \xE9 menor que 8."
  },
  // MA3
  {
    id: "q-ma3-1",
    skill_code: "MA3",
    skill_name: "Contagem e Reta Num\xE9rica at\xE9 10",
    track: "Matem\xE1tica",
    level: "Desbravador",
    statement: "Na reta num\xE9rica de 0 a 10, qual n\xFAmero fica logo depois do 6?",
    options: [
      { id: "a", text: "7" },
      { id: "b", text: "5" },
      { id: "c", text: "8" },
      { id: "d", text: "9" }
    ],
    correct_option_id: "a",
    explanation: "O sucessor imediato de 6 \xE9 7."
  },
  {
    id: "q-ma3-2",
    skill_code: "MA3",
    skill_name: "Contagem e Reta Num\xE9rica at\xE9 10",
    track: "Matem\xE1tica",
    level: "Desbravador",
    statement: "Qual n\xFAmero vem imediatamente ANTES do n\xFAmero 9?",
    options: [
      { id: "a", text: "8" },
      { id: "b", text: "10" },
      { id: "c", text: "7" },
      { id: "d", text: "6" }
    ],
    correct_option_id: "a",
    explanation: "O antecessor imediato de 9 \xE9 8."
  },
  // MA7
  {
    id: "q-ma7-1",
    skill_code: "MA7",
    skill_name: "Reta Num\xE9rica at\xE9 100",
    track: "Matem\xE1tica",
    level: "Desbravador",
    statement: "Qual \xE9 o sucessor (n\xFAmero que vem logo depois) do 49 na sequ\xEAncia num\xE9rica?",
    options: [
      { id: "a", text: "50" },
      { id: "b", text: "48" },
      { id: "c", text: "51" },
      { id: "d", text: "40" }
    ],
    correct_option_id: "a",
    explanation: "49 + 1 = 50."
  },
  {
    id: "q-ma7-2",
    skill_code: "MA7",
    skill_name: "Reta Num\xE9rica at\xE9 100",
    track: "Matem\xE1tica",
    level: "Desbravador",
    statement: "Na contagem de 10 em 10: 10, 20, 30, 40... qual \xE9 o pr\xF3ximo n\xFAmero?",
    options: [
      { id: "a", text: "50" },
      { id: "b", text: "45" },
      { id: "c", text: "60" },
      { id: "d", text: "100" }
    ],
    correct_option_id: "a",
    explanation: "40 + 10 = 50."
  },
  // MA9
  {
    id: "q-ma9-1",
    skill_code: "MA9",
    skill_name: "Fatos B\xE1sicos da Adi\xE7\xE3o Concreta",
    track: "Matem\xE1tica",
    level: "Desbravador",
    statement: "Lucas tinha 4 l\xE1pis e ganhou mais 3 de presente. Com quantos l\xE1pis ele ficou?",
    options: [
      { id: "a", text: "7 l\xE1pis" },
      { id: "b", text: "6 l\xE1pis" },
      { id: "c", text: "8 l\xE1pis" },
      { id: "d", text: "1 l\xE1pis" }
    ],
    correct_option_id: "a",
    explanation: "4 + 3 = 7."
  },
  {
    id: "q-ma9-2",
    skill_code: "MA9",
    skill_name: "Fatos B\xE1sicos da Adi\xE7\xE3o Concreta",
    track: "Matem\xE1tica",
    level: "Desbravador",
    statement: "Quanto \xE9 5 + 5?",
    options: [
      { id: "a", text: "10" },
      { id: "b", text: "9" },
      { id: "c", text: "11" },
      { id: "d", text: "15" }
    ],
    correct_option_id: "a",
    explanation: "5 + 5 = 10."
  },
  {
    id: "q-ma9-3",
    skill_code: "MA9",
    skill_name: "Fatos B\xE1sicos da Adi\xE7\xE3o Concreta",
    track: "Matem\xE1tica",
    level: "Desbravador",
    statement: "Em uma \xE1rvore pousaram 6 passarinhos. Depois chegaram mais 2. Quantos passarinhos h\xE1 na \xE1rvore agora?",
    options: [
      { id: "a", text: "8 passarinhos" },
      { id: "b", text: "7 passarinhos" },
      { id: "c", text: "9 passarinhos" },
      { id: "d", text: "4 passarinhos" }
    ],
    correct_option_id: "a",
    explanation: "6 + 2 = 8."
  },
  // MA11
  {
    id: "q-ma11-1",
    skill_code: "MA11",
    skill_name: "Valor Posicional e Fun\xE7\xE3o do Zero",
    track: "Matem\xE1tica",
    level: "Desbravador",
    statement: "No n\xFAmero 74, qual \xE9 o valor posicional do algarismo 7?",
    options: [
      { id: "a", text: "70 (7 dezenas)" },
      { id: "b", text: "7 unidades" },
      { id: "c", text: "700 (7 centenas)" },
      { id: "d", text: "4 unidades" }
    ],
    correct_option_id: "a",
    explanation: "O 7 ocupa a ordem das dezenas, valendo 70."
  },
  {
    id: "q-ma11-2",
    skill_code: "MA11",
    skill_name: "Valor Posicional e Fun\xE7\xE3o do Zero",
    track: "Matem\xE1tica",
    level: "Desbravador",
    statement: "Quantas dezenas completas existem no n\xFAmero 50?",
    options: [
      { id: "a", text: "5 dezenas" },
      { id: "b", text: "50 dezenas" },
      { id: "c", text: "0 dezenas" },
      { id: "d", text: "10 dezenas" }
    ],
    correct_option_id: "a",
    explanation: "50 unidades equivalem a 5 dezenas completas."
  },
  // MA15
  {
    id: "q-ma15-1",
    skill_code: "MA15",
    skill_name: "Fatos B\xE1sicos da Subtra\xE7\xE3o",
    track: "Matem\xE1tica",
    level: "Mochileiro",
    statement: "Cl\xE9o tinha 12 feij\xF5es no saco e separou 5 para plantar. Quantos feij\xF5es restaram no saco?",
    options: [
      { id: "a", text: "7 feij\xF5es" },
      { id: "b", text: "6 feij\xF5es" },
      { id: "c", text: "8 feij\xF5es" },
      { id: "d", text: "17 feij\xF5es" }
    ],
    correct_option_id: "a",
    explanation: "12 - 5 = 7 feij\xF5es."
  },
  {
    id: "q-ma15-2",
    skill_code: "MA15",
    skill_name: "Fatos B\xE1sicos da Subtra\xE7\xE3o",
    track: "Matem\xE1tica",
    level: "Mochileiro",
    statement: "Em uma caixa havia 15 ma\xE7\xE3s. Comeram 8. Quantas ma\xE7\xE3s sobraram?",
    options: [
      { id: "a", text: "7 ma\xE7\xE3s" },
      { id: "b", text: "6 ma\xE7\xE3s" },
      { id: "c", text: "9 ma\xE7\xE3s" },
      { id: "d", text: "8 ma\xE7\xE3s" }
    ],
    correct_option_id: "a",
    explanation: "15 - 8 = 7."
  },
  {
    id: "q-ma15-3",
    skill_code: "MA15",
    skill_name: "Fatos B\xE1sicos da Subtra\xE7\xE3o",
    track: "Matem\xE1tica",
    level: "Mochileiro",
    statement: "Quanto \xE9 20 menos 6?",
    options: [
      { id: "a", text: "14" },
      { id: "b", text: "16" },
      { id: "c", text: "12" },
      { id: "d", text: "26" }
    ],
    correct_option_id: "a",
    explanation: "20 - 6 = 14."
  },
  // MA19
  {
    id: "q-ma19-1",
    skill_code: "MA19",
    skill_name: "Algoritmo da Adi\xE7\xE3o e Subtra\xE7\xE3o com Reserva",
    track: "Matem\xE1tica",
    level: "Desbravador",
    statement: "Armando e efetuando a opera\xE7\xE3o 28 + 15 com reagrupamento, qual \xE9 o resultado?",
    options: [
      { id: "a", text: "43" },
      { id: "b", text: "33" },
      { id: "c", text: "42" },
      { id: "d", text: "53" }
    ],
    correct_option_id: "a",
    explanation: "8 + 5 = 13 (vai 1 dezena); 1 + 2 + 1 = 4 dezenas. Total: 43."
  },
  {
    id: "q-ma19-2",
    skill_code: "MA19",
    skill_name: "Algoritmo da Adi\xE7\xE3o e Subtra\xE7\xE3o com Reserva",
    track: "Matem\xE1tica",
    level: "Desbravador",
    statement: "Qual \xE9 o resultado da subtra\xE7\xE3o com empr\xE9stimo: 52 - 18?",
    options: [
      { id: "a", text: "34" },
      { id: "b", text: "44" },
      { id: "c", text: "36" },
      { id: "d", text: "24" }
    ],
    correct_option_id: "a",
    explanation: "Empresta 1 da dezena: 12 - 8 = 4 unidades; 4 - 1 = 3 dezenas -> 34."
  },
  // MA23
  {
    id: "q-ma23-1",
    skill_code: "MA23",
    skill_name: "N\xFAmeros at\xE9 1.000",
    track: "Matem\xE1tica",
    level: "Mochileiro",
    statement: "Como se escreve por extenso o n\xFAmero 358?",
    options: [
      { id: "a", text: "Trezentos e cinquenta e oito" },
      { id: "b", text: "Duzentos e cinquenta e oito" },
      { id: "c", text: "Trezentos e oitenta e cinco" },
      { id: "d", text: "Tr\xEAs mil e cinquenta e oito" }
    ],
    correct_option_id: "a",
    explanation: "300 (trezentos) + 50 (cinquenta) + 8 (oito)."
  },
  {
    id: "q-ma23-2",
    skill_code: "MA23",
    skill_name: "N\xFAmeros at\xE9 1.000",
    track: "Matem\xE1tica",
    level: "Mochileiro",
    statement: "Qual n\xFAmero \xE9 composto por 4 centenas, 2 dezenas e 9 unidades?",
    options: [
      { id: "a", text: "429" },
      { id: "b", text: "249" },
      { id: "c", text: "492" },
      { id: "d", text: "4290" }
    ],
    correct_option_id: "a",
    explanation: "400 + 20 + 9 = 429."
  },
  // MA26
  {
    id: "q-ma26-1",
    skill_code: "MA26",
    skill_name: "Fatos B\xE1sicos da Multiplica\xE7\xE3o",
    track: "Matem\xE1tica",
    level: "Mochileiro",
    statement: "Tr\xEAs amigos compraram 4 figurinhas cada um. Quantas figurinhas eles t\xEAm no total?",
    options: [
      { id: "a", text: "12 figurinhas" },
      { id: "b", text: "7 figurinhas" },
      { id: "c", text: "10 figurinhas" },
      { id: "d", text: "15 figurinhas" }
    ],
    correct_option_id: "a",
    explanation: "3 x 4 = 12 figurinhas."
  },
  {
    id: "q-ma26-2",
    skill_code: "MA26",
    skill_name: "Fatos B\xE1sicos da Multiplica\xE7\xE3o",
    track: "Matem\xE1tica",
    level: "Mochileiro",
    statement: "Quanto \xE9 5 x 6?",
    options: [
      { id: "a", text: "30" },
      { id: "b", text: "25" },
      { id: "c", text: "35" },
      { id: "d", text: "11" }
    ],
    correct_option_id: "a",
    explanation: "5 x 6 = 30."
  },
  {
    id: "q-ma26-3",
    skill_code: "MA26",
    skill_name: "Fatos B\xE1sicos da Multiplica\xE7\xE3o",
    track: "Matem\xE1tica",
    level: "Mochileiro",
    statement: "Em um estacionamento h\xE1 4 fileiras com 7 carros em cada fileira. Quantos carros h\xE1 ao todo?",
    options: [
      { id: "a", text: "28 carros" },
      { id: "b", text: "24 carros" },
      { id: "c", text: "32 carros" },
      { id: "d", text: "11 carros" }
    ],
    correct_option_id: "a",
    explanation: "4 x 7 = 28 carros."
  },
  // MA30
  {
    id: "q-ma30-1",
    skill_code: "MA30",
    skill_name: "Fatos B\xE1sicos da Divis\xE3o",
    track: "Matem\xE1tica",
    level: "Mochileiro",
    statement: "Se dividirmos 18 balas igualmente entre 3 crian\xE7as, quantas balas cada uma receber\xE1?",
    options: [
      { id: "a", text: "6 balas" },
      { id: "b", text: "5 balas" },
      { id: "c", text: "7 balas" },
      { id: "d", text: "9 balas" }
    ],
    correct_option_id: "a",
    explanation: "18 \xF7 3 = 6."
  },
  {
    id: "q-ma30-2",
    skill_code: "MA30",
    skill_name: "Fatos B\xE1sicos da Divis\xE3o",
    track: "Matem\xE1tica",
    level: "Mochileiro",
    statement: "Quanto \xE9 24 dividido por 4?",
    options: [
      { id: "a", text: "6" },
      { id: "b", text: "8" },
      { id: "c", text: "7" },
      { id: "d", text: "5" }
    ],
    correct_option_id: "a",
    explanation: "4 x 6 = 24, logo 24 \xF7 4 = 6."
  },
  // MA34
  {
    id: "q-ma34-1",
    skill_code: "MA34",
    skill_name: "Algoritmo da Divis\xE3o por Uma Ordem",
    track: "Matem\xE1tica",
    level: "Navegador",
    statement: "Qual \xE9 o quociente e o resto da divis\xE3o de 85 por 4?",
    options: [
      { id: "a", text: "Quociente 21 e resto 1" },
      { id: "b", text: "Quociente 20 e resto 5" },
      { id: "c", text: "Quociente 22 e resto 0" },
      { id: "d", text: "Quociente 19 e resto 3" }
    ],
    correct_option_id: "a",
    explanation: "21 x 4 = 84; 85 - 84 = resto 1."
  },
  {
    id: "q-ma34-2",
    skill_code: "MA34",
    skill_name: "Algoritmo da Divis\xE3o por Uma Ordem",
    track: "Matem\xE1tica",
    level: "Navegador",
    statement: "Uma f\xE1brica produziu 126 brinquedos e os embalou em caixas com 6 unidades cada. Quantas caixas foram preenchidas?",
    options: [
      { id: "a", text: "21 caixas exatas" },
      { id: "b", text: "20 caixas" },
      { id: "c", text: "22 caixas" },
      { id: "d", text: "18 caixas" }
    ],
    correct_option_id: "a",
    explanation: "126 \xF7 6 = 21 exatos."
  },
  // MA44
  {
    id: "q-ma44-1",
    skill_code: "MA44",
    skill_name: "Representa\xE7\xE3o de N\xFAmeros Fracion\xE1rios",
    track: "Matem\xE1tica",
    level: "Mergulhador",
    statement: "Uma pizza foi dividida em 8 peda\xE7os iguais e foram comidos 3 peda\xE7os. Que fra\xE7\xE3o representa a parte comida?",
    options: [
      { id: "a", text: "3/8" },
      { id: "b", text: "8/3" },
      { id: "c", text: "5/8" },
      { id: "d", text: "1/3" }
    ],
    correct_option_id: "a",
    explanation: "O numerador (3) indica as partes comidas e o denominador (8) o total."
  },
  {
    id: "q-ma44-2",
    skill_code: "MA44",
    skill_name: "Representa\xE7\xE3o de N\xFAmeros Fracion\xE1rios",
    track: "Matem\xE1tica",
    level: "Mergulhador",
    statement: "Qual fra\xE7\xE3o \xE9 equivalente a 1/2?",
    options: [
      { id: "a", text: "2/4" },
      { id: "b", text: "1/3" },
      { id: "c", text: "2/5" },
      { id: "d", text: "3/8" }
    ],
    correct_option_id: "a",
    explanation: "Multiplicando numerador e denominador por 2, 1/2 = 2/4."
  },
  // MA53
  {
    id: "q-ma53-1",
    skill_code: "MA53",
    skill_name: "Opera\xE7\xF5es com N\xFAmeros Decimais",
    track: "Matem\xE1tica",
    level: "Alpinista",
    statement: "Maria comprou um suco por R$ 4,75 e um sandu\xEDche por R$ 8,50. Quanto ela gastou no total?",
    options: [
      { id: "a", text: "R$ 13,25" },
      { id: "b", text: "R$ 12,25" },
      { id: "c", text: "R$ 13,50" },
      { id: "d", text: "R$ 12,75" }
    ],
    correct_option_id: "a",
    explanation: "4,75 + 8,50 = 13,25."
  },
  {
    id: "q-ma53-2",
    skill_code: "MA53",
    skill_name: "Opera\xE7\xF5es com N\xFAmeros Decimais",
    track: "Matem\xE1tica",
    level: "Alpinista",
    statement: "Quanto \xE9 15,6 menos 7,25?",
    options: [
      { id: "a", text: "8,35" },
      { id: "b", text: "8,45" },
      { id: "c", text: "7,35" },
      { id: "d", text: "8,25" }
    ],
    correct_option_id: "a",
    explanation: "15,60 - 7,25 = 8,35."
  },
  // MA71
  {
    id: "q-ma71-1",
    skill_code: "MA71",
    skill_name: "Proporcionalidade e Regra de Tr\xEAs",
    track: "Matem\xE1tica",
    level: "Aviador",
    statement: "Se 3 cadernos custam R$ 18,00, quanto custar\xE3o 5 cadernos iguais a esses?",
    options: [
      { id: "a", text: "R$ 30,00" },
      { id: "b", text: "R$ 24,00" },
      { id: "c", text: "R$ 36,00" },
      { id: "d", text: "R$ 28,00" }
    ],
    correct_option_id: "a",
    explanation: "Cada caderno custa 18 \xF7 3 = 6 reais. Logo 5 x 6 = R$ 30,00."
  },
  {
    id: "q-ma71-2",
    skill_code: "MA71",
    skill_name: "Proporcionalidade e Regra de Tr\xEAs",
    track: "Matem\xE1tica",
    level: "Aviador",
    statement: "Um carro percorre 120 km com 10 litros de combust\xEDvel. Quantos quil\xF4metros ele percorrer\xE1 com 15 litros na mesma velocidade?",
    options: [
      { id: "a", text: "180 km" },
      { id: "b", text: "160 km" },
      { id: "c", text: "200 km" },
      { id: "d", text: "150 km" }
    ],
    correct_option_id: "a",
    explanation: "Consumo: 12 km por litro. Com 15 litros: 15 x 12 = 180 km."
  },
  // MA92
  {
    id: "q-ma92-1",
    skill_code: "MA92",
    skill_name: "Equa\xE7\xF5es de 2\xBA Grau e Bh\xE1skara",
    track: "Matem\xE1tica",
    level: "Astronauta",
    statement: "Quais s\xE3o as ra\xEDzes reais da equa\xE7\xE3o quadr\xE1tica x\xB2 - 5x + 6 = 0?",
    options: [
      { id: "a", text: "x = 2 e x = 3" },
      { id: "b", text: "x = 1 e x = 6" },
      { id: "c", text: "x = -2 e x = -3" },
      { id: "d", text: "x = 0 e x = 5" }
    ],
    correct_option_id: "a",
    explanation: "Soma = 5 e Produto = 6. As solu\xE7\xF5es s\xE3o 2 e 3."
  },
  {
    id: "q-ma92-2",
    skill_code: "MA92",
    skill_name: "Equa\xE7\xF5es de 2\xBA Grau e Bh\xE1skara",
    track: "Matem\xE1tica",
    level: "Astronauta",
    statement: "Na f\xF3rmula de Bh\xE1skara, se o discriminante Delta (\u0394 = b\xB2 - 4ac) for igual a ZERO, a equa\xE7\xE3o possui:",
    options: [
      { id: "a", text: "Duas ra\xEDzes reais e iguais (uma \xFAnica raiz real dupla)" },
      { id: "b", text: "Duas ra\xEDzes reais distintas" },
      { id: "c", text: "Nenhuma raiz real" },
      { id: "d", text: "Infinitas solu\xE7\xF5es reais" }
    ],
    correct_option_id: "a",
    explanation: "\u0394 = 0 resulta em uma \xFAnica raiz real dupla."
  },
  // ========================== REDAÇÃO / ESCRITA ==========================
  // E1
  {
    id: "q-e1-1",
    skill_code: "E1",
    skill_name: "Preens\xE3o e Tra\xE7ado Motor do L\xE1pis",
    track: "Reda\xE7\xE3o",
    level: "Desbravador",
    statement: "Para escrever com firmeza sem cansar a m\xE3o, qual \xE9 a preens\xE3o correta recomendada para segurar o l\xE1pis?",
    options: [
      { id: "a", text: "Preens\xE3o em pin\xE7a tr\xEDpode (polegar, indicador e apoio do dedo m\xE9dio)" },
      { id: "b", text: "Agarrar o l\xE1pis com a m\xE3o inteira fechada em punho" },
      { id: "c", text: "Segurar com apenas a ponta do dedo mindinho" },
      { id: "d", text: "Apertar com as duas m\xE3os ao mesmo tempo" }
    ],
    correct_option_id: "a",
    explanation: "A pin\xE7a tr\xEDpode proporciona estabilidade e controle motor fino."
  },
  {
    id: "q-e1-2",
    skill_code: "E1",
    skill_name: "Preens\xE3o e Tra\xE7ado Motor do L\xE1pis",
    track: "Reda\xE7\xE3o",
    level: "Desbravador",
    statement: "Na escrita padr\xE3o da l\xEDngua portuguesa, em qual dire\xE7\xE3o escrevemos na folha de papel?",
    options: [
      { id: "a", text: "Da esquerda para a direita e de cima para baixo" },
      { id: "b", text: "Da direita para a esquerda e de baixo para cima" },
      { id: "c", text: "Em c\xEDrculos de dentro para fora" },
      { id: "d", text: "Aleatoriamente em qualquer canto da folha" }
    ],
    correct_option_id: "a",
    explanation: "A conven\xE7\xE3o do sistema ocidental de escrita \xE9 esquerda-direita, cima-baixo."
  },
  // E5
  {
    id: "q-e5-1",
    skill_code: "E5",
    skill_name: "Escrita com Correspond\xEAncia Sonora Direta",
    track: "Reda\xE7\xE3o",
    level: "Desbravador",
    statement: 'Como se escreve corretamente a palavra que representa o animal "SAPO"?',
    options: [
      { id: "a", text: "SAPO" },
      { id: "b", text: "SPO" },
      { id: "c", text: "APO" },
      { id: "d", text: "SOPO" }
    ],
    correct_option_id: "a",
    explanation: "S-A-P-O possui correspond\xEAncia grafema-fonema can\xF4nica completa."
  },
  {
    id: "q-e5-2",
    skill_code: "E5",
    skill_name: "Escrita com Correspond\xEAncia Sonora Direta",
    track: "Reda\xE7\xE3o",
    level: "Desbravador",
    statement: 'Para escrever o nome do brinquedo "BOLA", qual a sequ\xEAncia correta de letras?',
    options: [
      { id: "a", text: "B - O - L - A" },
      { id: "b", text: "P - O - L - A" },
      { id: "c", text: "B - A - L - O" },
      { id: "d", text: "B - L - A" }
    ],
    correct_option_id: "a",
    explanation: "B-O-L-A."
  },
  // E18
  {
    id: "q-e18-1",
    skill_code: "E18",
    skill_name: "Ditado de Palavras com Regularidades",
    track: "Reda\xE7\xE3o",
    level: "Desbravador",
    statement: 'De acordo com a regra ortogr\xE1fica, antes de "P" e "B" usamos sempre qual letra?',
    options: [
      { id: "a", text: "A letra M (como em CAMPO e POMBA)" },
      { id: "b", text: "A letra N (como em CANPO)" },
      { id: "c", text: "A letra R" },
      { id: "d", text: "A letra S" }
    ],
    correct_option_id: "a",
    explanation: "Regra regular contextual: usa-se M antes de P e B."
  },
  {
    id: "q-e18-2",
    skill_code: "E18",
    skill_name: "Ditado de Palavras com Regularidades",
    track: "Reda\xE7\xE3o",
    level: "Desbravador",
    statement: "Qual palavra est\xE1 escrita de forma ortograficamente correta?",
    options: [
      { id: "a", text: "CARRO" },
      { id: "b", text: "CARO (com som forte inicial no meio)" },
      { id: "c", text: "CANPO" },
      { id: "d", text: "TAMBOR" }
    ],
    correct_option_id: "a",
    explanation: "Entre duas vogais, o som forte de /R/ exige RR (CARRO)."
  },
  // E23
  {
    id: "q-e23-1",
    skill_code: "E23",
    skill_name: "Senten\xE7as com Sujeito e Verbo",
    track: "Reda\xE7\xE3o",
    level: "Mochileiro",
    statement: "Qual das op\xE7\xF5es forma uma ora\xE7\xE3o completa com sujeito, verbo e pontua\xE7\xE3o final adequada?",
    options: [
      { id: "a", text: "Os alunos leram um livro fascinante na biblioteca." },
      { id: "b", text: "O cachorro azul no gramado sem correr." },
      { id: "c", text: "Ontem \xE0 tarde muito bonito e ensolarado." },
      { id: "d", text: "Brinquedos da sala de jogos." }
    ],
    correct_option_id: "a",
    explanation: "Possui sujeito expl\xEDcito (Os alunos), verbo conjugado (leram) e sentido pleno."
  },
  {
    id: "q-e23-2",
    skill_code: "E23",
    skill_name: "Senten\xE7as com Sujeito e Verbo",
    track: "Reda\xE7\xE3o",
    level: "Mochileiro",
    statement: 'Para completar a frase com concord\xE2ncia verbal correta: "As crian\xE7as ________ no recreio alegremente."',
    options: [
      { id: "a", text: "brincaram" },
      { id: "b", text: "brincou" },
      { id: "c", text: "brincar" },
      { id: "d", text: "brincando" }
    ],
    correct_option_id: "a",
    explanation: "Sujeito no plural (As crian\xE7as) exige verbo na 3\xAA pessoa do plural (brincaram)."
  },
  // E34
  {
    id: "q-e34-1",
    skill_code: "E34",
    skill_name: "Estrutura Narrativa: In\xEDcio, Meio e Fim",
    track: "Reda\xE7\xE3o",
    level: "Navegador",
    statement: "Em uma reda\xE7\xE3o narrativa, qual elemento marca o desfecho da hist\xF3ria?",
    options: [
      { id: "a", text: "A resolu\xE7\xE3o do conflito e a conclus\xE3o das aventuras dos personagens" },
      { id: "b", text: "A apresenta\xE7\xE3o do nome do her\xF3i na primeira linha" },
      { id: "c", text: "O momento em que surge o primeiro perigo" },
      { id: "d", text: "A escolha do papel onde o texto ser\xE1 impresso" }
    ],
    correct_option_id: "a",
    explanation: "O desfecho encerra a narrativa demonstrando como o conflito foi superado."
  },
  {
    id: "q-e34-2",
    skill_code: "E34",
    skill_name: "Estrutura Narrativa: In\xEDcio, Meio e Fim",
    track: "Reda\xE7\xE3o",
    level: "Navegador",
    statement: "Qual express\xE3o comumente sinaliza uma transi\xE7\xE3o temporal para o cl\xEDmax da narrativa?",
    options: [
      { id: "a", text: "De repente / Inesperadamente" },
      { id: "b", text: "Era uma vez h\xE1 muito tempo" },
      { id: "c", text: "E todos viveram felizes" },
      { id: "d", text: "Fim da hist\xF3ria" }
    ],
    correct_option_id: "a",
    explanation: '"De repente" marca a ruptura do equil\xEDbrio e introduz o conflito.'
  },
  // E55
  {
    id: "q-e55-1",
    skill_code: "E55",
    skill_name: "Texto Argumentativo com Opini\xE3o Fundamentada",
    track: "Reda\xE7\xE3o",
    level: "Alpinista",
    statement: "Para convencer a dire\xE7\xE3o da escola a ampliar a horta comunit\xE1ria, qual argumento \xE9 mais consistente?",
    options: [
      { id: "a", text: "A horta propicia aulas pr\xE1ticas de ci\xEAncias e promove alimenta\xE7\xE3o saud\xE1vel comprovada" },
      { id: "b", text: "Porque eu acho as plantinhas verdes bonitas para tirar fotos" },
      { id: "c", text: "Porque todo mundo quer sair da sala sem fazer li\xE7\xE3o" },
      { id: "d", text: "Porque comer tomate \xE9 melhor do que matem\xE1tica" }
    ],
    correct_option_id: "a",
    explanation: "Argumento pedag\xF3gico e fundamentado em benef\xEDcios reais coletivos."
  },
  {
    id: "q-e55-2",
    skill_code: "E55",
    skill_name: "Texto Argumentativo com Opini\xE3o Fundamentada",
    track: "Reda\xE7\xE3o",
    level: "Alpinista",
    statement: "Qual conectivo \xE9 adequado para introduzir a conclus\xE3o de um par\xE1grafo argumentativo?",
    options: [
      { id: "a", text: "Portanto / Logo" },
      { id: "b", text: "Mas / Por\xE9m" },
      { id: "c", text: "Por outro lado" },
      { id: "d", text: "Primeiramente" }
    ],
    correct_option_id: "a",
    explanation: '"Portanto" sintetiza a dedu\xE7\xE3o l\xF3gica e fecha o racioc\xEDnio.'
  },
  // E72
  {
    id: "q-e72-1",
    skill_code: "E72",
    skill_name: "Produ\xE7\xE3o Multimodal de N\xEDvel Astronauta",
    track: "Reda\xE7\xE3o",
    level: "Astronauta",
    statement: "Em uma campanha comunit\xE1ria multimodal sobre reciclagem, qual combina\xE7\xE3o amplia o engajamento?",
    options: [
      { id: "a", text: "Texto claro aliado a infogr\xE1ficos com dados estat\xEDsticos e chamadas de a\xE7\xE3o diretas" },
      { id: "b", text: "Apenas texto corrido em fonte ileg\xEDvel sem nenhuma ilustra\xE7\xE3o" },
      { id: "c", text: "Apenas imagens engra\xE7adas sem qualquer informa\xE7\xE3o explicativa" },
      { id: "d", text: "Um \xE1udio inaud\xEDvel de 10 segundos sem mensagem" }
    ],
    correct_option_id: "a",
    explanation: "A multimodalidade combina recursos verbais e visuais sinergicamente."
  },
  {
    id: "q-e72-2",
    skill_code: "E72",
    skill_name: "Produ\xE7\xE3o Multimodal de N\xEDvel Astronauta",
    track: "Reda\xE7\xE3o",
    level: "Astronauta",
    statement: "Qual elemento garante coer\xEAncia tem\xE1tica em uma reportagem multim\xEDdia complexa?",
    options: [
      { id: "a", text: "Alinhamento rigoroso entre narrativa textual, gr\xE1ficos de apoio e legendas" },
      { id: "b", text: "Inserir v\xEDdeos aleat\xF3rios que tratem de assuntos desconexos" },
      { id: "c", text: "Trocar de opini\xE3o e de foco a cada par\xE1grafo sem justificativa" },
      { id: "d", text: "N\xE3o citar a autoria das pesquisas consultadas" }
    ],
    correct_option_id: "a",
    explanation: "A coes\xE3o intersemi\xF3tica assegura que todos os formatos reforcem a mesma mensagem central."
  },
  // ========================== INGLÊS ==========================
  // IL2
  {
    id: "q-il2-1",
    skill_code: "IL2",
    skill_name: "Reconhecimento de Palavras em Ingl\xEAs",
    track: "Ingl\xEAs",
    level: "Desbravador",
    statement: "Qual das palavras abaixo pertence \xE0 l\xEDngua inglesa e \xE9 muito usada no Brasil?",
    options: [
      { id: "a", text: "HOT DOG" },
      { id: "b", text: "CACHORRO" },
      { id: "c", text: "PANELA" },
      { id: "d", text: "JANELA" }
    ],
    correct_option_id: "a",
    explanation: '"Hot dog" \xE9 uma express\xE3o origin\xE1ria da l\xEDngua inglesa.'
  },
  {
    id: "q-il2-2",
    skill_code: "IL2",
    skill_name: "Reconhecimento de Palavras em Ingl\xEAs",
    track: "Ingl\xEAs",
    level: "Desbravador",
    statement: 'A palavra "STOP" vista em placas de tr\xE2nsito significa:',
    options: [
      { id: "a", text: "PARE" },
      { id: "b", text: "SIGA" },
      { id: "c", text: "CORRA" },
      { id: "d", text: "PULSE" }
    ],
    correct_option_id: "a",
    explanation: "STOP significa PARE em ingl\xEAs."
  },
  // IL3
  {
    id: "q-il3-1",
    skill_code: "IL3",
    skill_name: "Cumprimentos em Ingl\xEAs",
    track: "Ingl\xEAs",
    level: "Desbravador",
    statement: "Quando voc\xEA encontra um amigo pela manh\xE3, qual cumprimento em ingl\xEAs \xE9 apropriado?",
    options: [
      { id: "a", text: "Good morning" },
      { id: "b", text: "Good night" },
      { id: "c", text: "Goodbye" },
      { id: "d", text: "See you next year" }
    ],
    correct_option_id: "a",
    explanation: '"Good morning" significa "Bom dia".'
  },
  {
    id: "q-il3-2",
    skill_code: "IL3",
    skill_name: "Cumprimentos em Ingl\xEAs",
    track: "Ingl\xEAs",
    level: "Desbravador",
    statement: "Ao se despedir de algu\xE9m no final da aula, qual express\xE3o em ingl\xEAs voc\xEA pode dizer?",
    options: [
      { id: "a", text: "Bye / See you soon" },
      { id: "b", text: "Hello" },
      { id: "c", text: "Good morning" },
      { id: "d", text: "Welcome" }
    ],
    correct_option_id: "a",
    explanation: '"Bye" \xE9 tchau/despedida.'
  },
  // IR10
  {
    id: "q-ir10-1",
    skill_code: "IR10",
    skill_name: "Compreens\xE3o de Adjetivos B\xE1sicos",
    track: "Ingl\xEAs",
    level: "Mochileiro",
    statement: 'Na ora\xE7\xE3o "The elephant is very BIG", o que significa a palavra "BIG"?',
    options: [
      { id: "a", text: "Grande" },
      { id: "b", text: "Pequeno" },
      { id: "c", text: "R\xE1pido" },
      { id: "d", text: "Azul" }
    ],
    correct_option_id: "a",
    explanation: "Big = grande."
  },
  {
    id: "q-ir10-2",
    skill_code: "IR10",
    skill_name: "Compreens\xE3o de Adjetivos B\xE1sicos",
    track: "Ingl\xEAs",
    level: "Mochileiro",
    statement: 'O ant\xF4nimo em ingl\xEAs de "HOT" (quente) \xE9:',
    options: [
      { id: "a", text: "COLD" },
      { id: "b", text: "WARM" },
      { id: "c", text: "TALL" },
      { id: "d", text: "FAST" }
    ],
    correct_option_id: "a",
    explanation: "Hot (quente) x Cold (frio)."
  },
  // IS8
  {
    id: "q-is8-1",
    skill_code: "IS8",
    skill_name: "Apresenta\xE7\xE3o Pessoal em Ingl\xEAs",
    track: "Ingl\xEAs",
    level: "Mochileiro",
    statement: 'Como voc\xEA responde em ingl\xEAs \xE0 pergunta: "What is your name?"',
    options: [
      { id: "a", text: "My name is Pedro." },
      { id: "b", text: "I am 10 o\u2019clock." },
      { id: "c", text: "I live in Tuesday." },
      { id: "d", text: "Yes, please." }
    ],
    correct_option_id: "a",
    explanation: '"My name is..." informa o nome pr\xF3prio.'
  },
  {
    id: "q-is8-2",
    skill_code: "IS8",
    skill_name: "Apresenta\xE7\xE3o Pessoal em Ingl\xEAs",
    track: "Ingl\xEAs",
    level: "Mochileiro",
    statement: 'Para dizer a sua idade ("Eu tenho 9 anos") em ingl\xEAs, a frase correta \xE9:',
    options: [
      { id: "a", text: "I am nine years old." },
      { id: "b", text: "I have nine years." },
      { id: "c", text: "My age nine." },
      { id: "d", text: "Nine old years me." }
    ],
    correct_option_id: "a",
    explanation: 'Em ingl\xEAs utiliza-se o verbo to be: "I am [age] years old".'
  },
  // ========================== DESCOBERTA / CIÊNCIAS ==========================
  // D1
  {
    id: "q-d1-1",
    skill_code: "D1",
    skill_name: "Observa\xE7\xE3o do Ambiente e Seres Vivos",
    track: "Descoberta",
    level: "Desbravador",
    statement: "Qual das op\xE7\xF5es abaixo representa um SER VIVO que nasce, cresce, se reproduz e morre?",
    options: [
      { id: "a", text: "Uma planta de girassol" },
      { id: "b", text: "Uma pedra do jardim" },
      { id: "c", text: "Um brinquedo de pl\xE1stico" },
      { id: "d", text: "Uma po\xE7a de \xE1gua" }
    ],
    correct_option_id: "a",
    explanation: "O girassol \xE9 um organismo vegetal vivo."
  },
  {
    id: "q-d1-2",
    skill_code: "D1",
    skill_name: "Observa\xE7\xE3o do Ambiente e Seres Vivos",
    track: "Descoberta",
    level: "Desbravador",
    statement: "De que as plantas precisam para realizar a fotoss\xEDntese e crescer com sa\xFAde?",
    options: [
      { id: "a", text: "Luz solar, \xE1gua, ar e nutrientes do solo" },
      { id: "b", text: "Apenas escurid\xE3o total" },
      { id: "c", text: "Suco de refrigerante e pl\xE1stico" },
      { id: "d", text: "Frio congelante cont\xEDnuo" }
    ],
    correct_option_id: "a",
    explanation: "Luz solar e \xE1gua s\xE3o vitais para a vida vegetal."
  },
  // D6
  {
    id: "q-d6-1",
    skill_code: "D6",
    skill_name: "Ciclo da \xC1gua e Estados F\xEDsicos",
    track: "Descoberta",
    level: "Mochileiro",
    statement: "Quando a \xE1gua l\xEDquida \xE9 aquecida e se transforma em vapor, qual mudan\xE7a de estado ocorreu?",
    options: [
      { id: "a", text: "Evapora\xE7\xE3o / Vaporiza\xE7\xE3o" },
      { id: "b", text: "Solidifica\xE7\xE3o" },
      { id: "c", text: "Fus\xE3o" },
      { id: "d", text: "Congelamento" }
    ],
    correct_option_id: "a",
    explanation: "Do l\xEDquido para g\xE1s/vapor = evapora\xE7\xE3o."
  },
  {
    id: "q-d6-2",
    skill_code: "D6",
    skill_name: "Ciclo da \xC1gua e Estados F\xEDsicos",
    track: "Descoberta",
    level: "Mochileiro",
    statement: "Em que estado f\xEDsico se encontra uma pedra de gelo?",
    options: [
      { id: "a", text: "Estado s\xF3lido" },
      { id: "b", text: "Estado l\xEDquido" },
      { id: "c", text: "Estado gasoso" },
      { id: "d", text: "Estado plasm\xE1tico" }
    ],
    correct_option_id: "a",
    explanation: "Gelo \xE9 \xE1gua no estado s\xF3lido."
  },
  // D15
  {
    id: "q-d15-1",
    skill_code: "D15",
    skill_name: "Corpo Humano e H\xE1bitos Saud\xE1veis",
    track: "Descoberta",
    level: "Navegador",
    statement: "Qual \xF3rg\xE3o do corpo humano \xE9 respons\xE1vel por bombear o sangue para todos os tecidos e \xF3rg\xE3os?",
    options: [
      { id: "a", text: "Cora\xE7\xE3o" },
      { id: "b", text: "Pulm\xE3o" },
      { id: "c", text: "Est\xF4mago" },
      { id: "d", text: "F\xEDgado" }
    ],
    correct_option_id: "a",
    explanation: "O cora\xE7\xE3o \xE9 o m\xFAsculo propulsor do sistema circulat\xF3rio."
  },
  {
    id: "q-d15-2",
    skill_code: "D15",
    skill_name: "Corpo Humano e H\xE1bitos Saud\xE1veis",
    track: "Descoberta",
    level: "Navegador",
    statement: "Por que o consumo balanceado de \xE1gua, frutas e legumes \xE9 fundamental para o organismo?",
    options: [
      { id: "a", text: "Fornece vitaminas, sais minerais e fibras essenciais para a imunidade e digest\xE3o" },
      { id: "b", text: "Apenas para mudar a cor da pele" },
      { id: "c", text: "Porque impede a respira\xE7\xE3o" },
      { id: "d", text: "N\xE3o traz nenhum benef\xEDcio comprovado" }
    ],
    correct_option_id: "a",
    explanation: "Nutrientes e hidrata\xE7\xE3o mant\xE9m a homeostase e o sistema imunol\xF3gico forte."
  },
  // ========================== HABILIDADES PARA A VIDA ==========================
  // H1
  {
    id: "q-h1-1",
    skill_code: "H1",
    skill_name: "Controle de Aten\xE7\xE3o e Foco na Tarefa",
    track: "Habilidades para a Vida",
    level: "Desbravador",
    statement: "Quando o professor est\xE1 explicando uma atividade nova e h\xE1 barulho no corredor, o que ajuda voc\xEA a manter o foco?",
    options: [
      { id: "a", text: "Olhar para o professor, ouvir a instru\xE7\xE3o com calma e pedir ajuda se tiver d\xFAvida" },
      { id: "b", text: "Sair correndo para olhar o que est\xE1 acontecendo l\xE1 fora" },
      { id: "c", text: "Come\xE7ar a conversar alto com o colega da frente" },
      { id: "d", text: "Guardar o material na mochila e desistir" }
    ],
    correct_option_id: "a",
    explanation: "Aten\xE7\xE3o sustentada e foco na orienta\xE7\xE3o garantem o aprendizado."
  },
  {
    id: "q-h1-2",
    skill_code: "H1",
    skill_name: "Controle de Aten\xE7\xE3o e Foco na Tarefa",
    track: "Habilidades para a Vida",
    level: "Desbravador",
    statement: "Durante a leitura individual, qual atitude demonstra persist\xEAncia e concentra\xE7\xE3o?",
    options: [
      { id: "a", text: "Terminar a leitura da p\xE1gina antes de mudar de atividade" },
      { id: "b", text: "Levantar da cadeira a cada dez segundos" },
      { id: "c", text: "Riscar a folha do livro" },
      { id: "d", text: "Tirar o l\xE1pis da m\xE3o do colega" }
    ],
    correct_option_id: "a",
    explanation: "Concluir a etapa estabelecida exercita a fun\xE7\xE3o executiva de foco."
  },
  // H2
  {
    id: "q-h2-1",
    skill_code: "H2",
    skill_name: "Controle Inibit\xF3rio de Impulsos",
    track: "Habilidades para a Vida",
    level: "Desbravador",
    statement: "Durante uma roda de conversa, quando voc\xEA tem uma ideia interessante mas outro colega est\xE1 falando, o que deve fazer?",
    options: [
      { id: "a", text: "Levantar a m\xE3o, esperar a sua vez com calma e escutar o colega" },
      { id: "b", text: "Gritar por cima da voz do colega at\xE9 ele parar" },
      { id: "c", text: "Tapar os ouvidos e fingir que n\xE3o ouve" },
      { id: "d", text: "Empurrar a cadeira para chamar aten\xE7\xE3o" }
    ],
    correct_option_id: "a",
    explanation: "O controle inibit\xF3rio e a escuta respeitosa s\xE3o essenciais para a conviv\xEAncia."
  },
  {
    id: "q-h2-2",
    skill_code: "H2",
    skill_name: "Controle Inibit\xF3rio de Impulsos",
    track: "Habilidades para a Vida",
    level: "Desbravador",
    statement: "Em um jogo em que voc\xEA perdeu a rodada, qual \xE9 a atitude de autorregula\xE7\xE3o esperada?",
    options: [
      { id: "a", text: "Parabenizar o colega vencedor e planejar uma estrat\xE9gia melhor para a pr\xF3xima" },
      { id: "b", text: "Jogar o tabuleiro no ch\xE3o e chorar com raiva" },
      { id: "c", text: "Dizer que ningu\xE9m mais pode brincar" },
      { id: "d", text: "Trapacear para tentar ganhar \xE0 for\xE7a" }
    ],
    correct_option_id: "a",
    explanation: "Aceitar derrotas tempor\xE1rias e regular as emo\xE7\xF5es desenvolve resili\xEAncia."
  },
  // H6
  {
    id: "q-h6-1",
    skill_code: "H6",
    skill_name: "Nomea\xE7\xE3o de Emo\xE7\xF5es Pr\xF3prias",
    track: "Habilidades para a Vida",
    level: "Desbravador",
    statement: "Quando seu cora\xE7\xE3o bate r\xE1pido, as m\xE3os suam e voc\xEA fica com medo de errar, qual emo\xE7\xE3o voc\xEA provavelmente est\xE1 sentindo?",
    options: [
      { id: "a", text: "Ansiedade ou inseguran\xE7a" },
      { id: "b", text: "T\xE9dio" },
      { id: "c", text: "Sono profundo" },
      { id: "d", text: "Alegria euf\xF3rica" }
    ],
    correct_option_id: "a",
    explanation: "Reconhecer sinais f\xEDsicos da ansiedade \xE9 o primeiro passo para autorregula\xE7\xE3o."
  },
  {
    id: "q-h6-2",
    skill_code: "H6",
    skill_name: "Nomea\xE7\xE3o de Emo\xE7\xF5es Pr\xF3prias",
    track: "Habilidades para a Vida",
    level: "Desbravador",
    statement: "Sentir frustra\xE7\xE3o ap\xF3s n\xE3o conseguir montar um quebra-cabe\xE7a na primeira tentativa \xE9:",
    options: [
      { id: "a", text: "Normal, e podemos respirar fundo e tentar de novo com uma nova estrat\xE9gia" },
      { id: "b", text: "Proibido e vergonhoso" },
      { id: "c", text: "Sinal de que voc\xEA nunca vai aprender" },
      { id: "d", text: "Motivo para nunca mais brincar de nada" }
    ],
    correct_option_id: "a",
    explanation: "Sentir frustra\xE7\xE3o \xE9 humano; a mentalidade de crescimento nos estimula a recome\xE7ar."
  },
  // H7
  {
    id: "q-h7-1",
    skill_code: "H7",
    skill_name: "Empatia e Percep\xE7\xE3o do Outro",
    track: "Habilidades para a Vida",
    level: "Mochileiro",
    statement: "Voc\xEA repara que um colega novo est\xE1 sentado sozinho no canto do p\xE1tio com o olhar triste. Qual a\xE7\xE3o demonstra empatia?",
    options: [
      { id: "a", text: "Aproximar-se gentilmente, perguntar o nome dele e convid\xE1-lo para brincar" },
      { id: "b", text: "Apontar para ele e dar risada com outros colegas" },
      { id: "c", text: "Ignorar completamente porque ele n\xE3o \xE9 seu amigo de longa data" },
      { id: "d", text: "Pegar o lanche dele escondido" }
    ],
    correct_option_id: "a",
    explanation: "Acolher e incluir demonstra empatia ativa e sensibilidade com o pr\xF3ximo."
  },
  {
    id: "q-h7-2",
    skill_code: "H7",
    skill_name: "Empatia e Percep\xE7\xE3o do Outro",
    track: "Habilidades para a Vida",
    level: "Mochileiro",
    statement: "O que significa se colocar no lugar do outro (empatia)?",
    options: [
      { id: "a", text: "Tentar compreender como o outro se sente e agir com respeito e cuidado" },
      { id: "b", text: "Usar as roupas e o material do colega" },
      { id: "c", text: "Mandar no que o colega deve fazer" },
      { id: "d", text: "Concordar com tudo mesmo quando algo estiver errado" }
    ],
    correct_option_id: "a",
    explanation: "Empatia \xE9 a capacidade de perceber os sentimentos e perspectivas alheias."
  },
  // H11
  {
    id: "q-h11-1",
    skill_code: "H11",
    skill_name: "Explora\xE7\xE3o de Pontos Fortes e Metas",
    track: "Habilidades para a Vida",
    level: "Navegador",
    statement: "Ao perceber que voc\xEA desenha muito bem, mas tem dificuldade em tabuada, qual \xE9 o melhor plano de autoaperfei\xE7oamento?",
    options: [
      { id: "a", text: "Usar a criatividade dos desenhos para criar jogos de memoriza\xE7\xE3o e treinar 15 minutos por dia" },
      { id: "b", text: "Desistir de matem\xE1tica para sempre e s\xF3 desenhar" },
      { id: "c", text: "Dizer que desenhar n\xE3o tem valor nenhum" },
      { id: "d", text: "Esconder as dificuldades para ningu\xE9m descobrir" }
    ],
    correct_option_id: "a",
    explanation: "Aproveitar pontos fortes para superar pontos de vulnerabilidade."
  },
  {
    id: "q-h11-2",
    skill_code: "H11",
    skill_name: "Explora\xE7\xE3o de Pontos Fortes e Metas",
    track: "Habilidades para a Vida",
    level: "Navegador",
    statement: "Uma meta de estudo eficiente deve ser:",
    options: [
      { id: "a", text: "Clara, realista e dividida em pequenos passos di\xE1rios" },
      { id: "b", text: "Imposs\xEDvel de atingir para causar frustra\xE7\xE3o" },
      { id: "c", text: "Deixar tudo para a v\xE9spera da prova" },
      { id: "d", text: "Depender apenas da sorte" }
    ],
    correct_option_id: "a",
    explanation: "Metas alcan\xE7\xE1veis e graduais estruturam o plano de desenvolvimento."
  },
  // H14
  {
    id: "q-h14-1",
    skill_code: "H14",
    skill_name: "Persist\xEAncia Diante de Desafios Dif\xEDceis",
    track: "Habilidades para a Vida",
    level: "Mergulhador",
    statement: 'A teoria da "Mentalidade de Crescimento" (Carol Dweck) ensina que:',
    options: [
      { id: "a", text: "A intelig\xEAncia e as habilidades podem ser desenvolvidas com dedica\xE7\xE3o, esfor\xE7o e boas estrat\xE9gias" },
      { id: "b", text: "Nascemos sabendo tudo e nada pode mudar" },
      { id: "c", text: "Erros indicam falta definitiva de capacidade" },
      { id: "d", text: "Quem se esfor\xE7a \xE9 porque n\xE3o \xE9 inteligente" }
    ],
    correct_option_id: "a",
    explanation: "Dedica\xE7\xE3o e pr\xE1tica deliberada constroem novas conex\xF5es neurais."
  },
  {
    id: "q-h14-2",
    skill_code: "H14",
    skill_name: "Persist\xEAncia Diante de Desafios Dif\xEDceis",
    track: "Habilidades para a Vida",
    level: "Mergulhador",
    statement: "Quando um experimento cient\xEDfico em grupo n\xE3o d\xE1 o resultado esperado, a postura resiliente \xE9:",
    options: [
      { id: "a", text: "Analisar as etapas, identificar onde houve a falha e testar novamente com novos ajustes" },
      { id: "b", text: "Culpar os colegas e abandonar o laborat\xF3rio" },
      { id: "c", text: "Inventar dados falsos para parecer que deu certo" },
      { id: "d", text: "Chorar e dizer que a ci\xEAncia \xE9 in\xFAtil" }
    ],
    correct_option_id: "a",
    explanation: "O erro \xE9 mat\xE9ria-prima para investiga\xE7\xE3o e aprimoramento cont\xEDnuo."
  },
  // H16
  {
    id: "q-h16-1",
    skill_code: "H16",
    skill_name: "A\xE7\xE3o Pr\xF3-Social e Ajuda M\xFAtua",
    track: "Habilidades para a Vida",
    level: "Alpinista",
    statement: "O que define um comportamento pr\xF3-social em uma comunidade escolar?",
    options: [
      { id: "a", text: "A\xE7\xF5es volunt\xE1rias que beneficiam outras pessoas ou o bem comum sem esperar recompensa imediata" },
      { id: "b", text: "Ajudar algu\xE9m apenas se a pessoa pagar em dinheiro" },
      { id: "c", text: "Cuidar exclusivamente dos pr\xF3prios pertences e interesses" },
      { id: "d", text: "Competir contra os colegas o tempo todo" }
    ],
    correct_option_id: "a",
    explanation: "Comportamento pr\xF3-social \xE9 altru\xEDsta e voltado para a coopera\xE7\xE3o coletiva."
  },
  {
    id: "q-h16-2",
    skill_code: "H16",
    skill_name: "A\xE7\xE3o Pr\xF3-Social e Ajuda M\xFAtua",
    track: "Habilidades para a Vida",
    level: "Alpinista",
    statement: "Qual iniciativa na escola expressa cidadania solid\xE1ria?",
    options: [
      { id: "a", text: "Organizar uma campanha de arrecada\xE7\xE3o de agasalhos e livros para fam\xEDlias do bairro" },
      { id: "b", text: "Deixar o lixo no ch\xE3o do p\xE1tio para os funcion\xE1rios limparem" },
      { id: "c", text: "Pegar o lanche dos menores na fila do refeit\xF3rio" },
      { id: "d", text: "Pichar os muros da institui\xE7\xE3o" }
    ],
    correct_option_id: "a",
    explanation: "Engajamento comunit\xE1rio alinhado aos Objetivos de Desenvolvimento Sustent\xE1vel (ODS)."
  },
  // H21
  {
    id: "q-h21-1",
    skill_code: "H21",
    skill_name: "Resolu\xE7\xE3o Positiva de Conflitos",
    track: "Habilidades para a Vida",
    level: "Astronauta",
    statement: "Em uma discord\xE2ncia acalorada sobre a escolha do tema do projeto final, qual t\xE9cnica de media\xE7\xE3o pac\xEDfica \xE9 mais produtiva?",
    options: [
      { id: "a", text: "Escuta ativa de cada lado, identifica\xE7\xE3o dos pontos em comum e busca de um consenso negociado" },
      { id: "b", text: "Resolver na agress\xE3o verbal e f\xEDsica" },
      { id: "c", text: "Apenas quem gritar mais alto imp\xF5e a sua vontade" },
      { id: "d", text: "Desfazer o grupo e n\xE3o entregar o trabalho" }
    ],
    correct_option_id: "a",
    explanation: "A media\xE7\xE3o e a comunica\xE7\xE3o n\xE3o-violenta (CNV) alcan\xE7am solu\xE7\xF5es integrativas."
  },
  {
    id: "q-h21-2",
    skill_code: "H21",
    skill_name: "Resolu\xE7\xE3o Positiva de Conflitos",
    track: "Habilidades para a Vida",
    level: "Astronauta",
    statement: "A Comunica\xE7\xE3o N\xE3o-Violenta (CNV) baseia-se em quatro passos sequenciais:",
    options: [
      { id: "a", text: "Observa\xE7\xE3o, Sentimento, Necessidade e Pedido claro" },
      { id: "b", text: "Acusa\xE7\xE3o, Julgamento, Exig\xEAncia e Puni\xE7\xE3o" },
      { id: "c", text: "Sil\xEAncio, Ressentimento, Fofoca e Vingan\xE7a" },
      { id: "d", text: "Fuga, Distanciamento, Apatia e Desprezo" }
    ],
    correct_option_id: "a",
    explanation: "Os 4 pilares da CNV de Marshall Rosenberg: Observa\xE7\xE3o, Sentimento, Necessidade e Pedido."
  }
];
var COMPREHENSIVE_QUESTIONS = RAW_COMPREHENSIVE_QUESTIONS.map(varyOptionsForQuestion);
function getQuestionsForSkill(skillCode) {
  const baseList = COMPREHENSIVE_QUESTIONS.filter((q) => q.skill_code === skillCode);
  const poolList = getTrackSpecificPool(skillCode);
  const combined = [...baseList];
  for (const item of poolList) {
    if (!combined.some((q) => q.id === item.id)) {
      combined.push(item);
    }
  }
  if (combined.length < 6) {
    for (let i = combined.length; i < 8; i++) {
      combined.push(generateDynamicQuestion(skillCode, i + 1));
    }
  }
  return combined;
}
var DYNAMIC_QUESTION_CACHE = /* @__PURE__ */ new Map();
function getNextUnaskedQuestion(skillCode, answeredQuestionIds, variantSeed = 0) {
  const candidates = getQuestionsForSkill(skillCode);
  const unasked = candidates.find((q) => !answeredQuestionIds.includes(q.id));
  if (unasked) {
    DYNAMIC_QUESTION_CACHE.set(unasked.id, unasked);
    return unasked;
  }
  const freshIndex = answeredQuestionIds.length + variantSeed + 10;
  const generated = generateDynamicQuestion(skillCode, freshIndex);
  DYNAMIC_QUESTION_CACHE.set(generated.id, generated);
  return generated;
}
function findQuestionById(questionId) {
  if (DYNAMIC_QUESTION_CACHE.has(questionId)) {
    return DYNAMIC_QUESTION_CACHE.get(questionId);
  }
  const staticFound = COMPREHENSIVE_QUESTIONS.find((q) => q.id === questionId);
  if (staticFound) return staticFound;
  for (const node of ATIVA_COMPETENCY_TREE) {
    const pool = getTrackSpecificPool(node.code);
    const inPool = pool.find((q) => q.id === questionId);
    if (inPool) return inPool;
  }
  return void 0;
}
var ALL_COMPETENCY_ACTIVITIES = ATIVA_COMPETENCY_TREE.map((node) => {
  const mascotMap = {
    Leitura: "Guima",
    Matem\u00E1tica: "Cl\xE9o",
    Reda\u00E7\u00E3o: "\xC9dgar",
    Ingl\u00EAs: "Sydney",
    Descoberta: "Ada",
    "Habilidades para a Vida": "Garu",
    Linguagens: "Guima & Ayla"
  };
  const mascot = mascotMap[node.track] || "Guima";
  return {
    id: `act-${node.code.toLowerCase()}`,
    skill_code: node.code,
    target_skill_code: node.code,
    skill_name: node.name,
    activity_name: `Oficina de ${node.name}`,
    title: `Oficina de ${node.name} (${node.code})`,
    description: node.description,
    track: node.track,
    required_level: node.level,
    duration_minutes: 45,
    age_group: node.grade_level || "Ensino Fundamental",
    suggested_group_size: "Grupos heterog\xEAneos de 3 a 4 alunos",
    character_mascot: mascot,
    materials: [
      "Cart\xF5es pedag\xF3gicos ilustrados ATIVA",
      "Material manipul\xE1vel concreto (fichas, tampinhas ou blocos)",
      "Caderno de registro de descobertas do estudante",
      "Painel coletivo de sistematiza\xE7\xE3o da turma"
    ],
    full_guide: {
      preparation: `Organizar a sala em ilhas colaborativas. Dispor sobre as mesas os materiais espec\xEDficos para a compet\xEAncia ${node.code} (${node.name}), garantindo que cada equipe tenha recursos concretos para investiga\xE7\xE3o e manipula\xE7\xE3o.`,
      first_moment: `Acolhimento e ativa\xE7\xE3o de conhecimentos pr\xE9vios: O educador apresenta a pergunta disparadora ligada ao eixo ${node.cognitiveAxis}. Utiliza a mascote ${mascot} para engajar os estudantes e contextualizar o objetivo: "${node.objective}".`,
      second_moment: `Investiga\xE7\xE3o colaborativa em duplas ou trios: Os alunos realizam a din\xE2mica pr\xE1tica orientada, formulando hip\xF3teses e testando solu\xE7\xF5es pr\xE1ticas para consolidar a compet\xEAncia ${node.code}. O professor circula oferecendo media\xE7\xE3o ajustada \xE0 Zona de Desenvolvimento Proximal.`,
      review: `Sistematiza\xE7\xE3o e celebra\xE7\xE3o da conquista: Roda de partilha onde as equipes compartilham suas conclus\xF5es. O educador conecta as descobertas aos conceitos cient\xEDficos e registra a evolu\xE7\xE3o na \xE1rvore da Matriz ATIVA.`
    },
    differentiation: {
      support: `Oferecer pistas visuais, modelos t\xE1teis e redu\xE7\xE3o do n\xFAmero de est\xEDmulos concorrentes, permitindo tempo estendido e media\xE7\xE3o passo a passo com o educador.`,
      challenge: `Estimular o aluno a formular novas perguntas investigativas, atuar como monitor de um colega ou propor uma aplica\xE7\xE3o autoral do conhecimento para a comunidade.`
    }
  };
});

// src/data/adaptiveEngine.ts
function initializeAdaptiveSession(params) {
  const track = params.track || "Leitura";
  const orderedSkills = getOrderedSkillsForTrack(track);
  const startingSkillCode = getStartingSkillForStudent(params.student, track);
  const initialSkillIndex = Math.max(0, orderedSkills.indexOf(startingSkillCode));
  const activeSkillCode = orderedSkills[initialSkillIndex] || orderedSkills[0];
  const skillQuestions = getQuestionsForSkill(activeSkillCode);
  const initialQuestion = skillQuestions[0] || COMPREHENSIVE_QUESTIONS[0];
  const session = {
    id: params.sessionId,
    assessment_id: params.assessmentId || `mapa-${Date.now()}`,
    student_id: params.student?.id || "std-1",
    track,
    current_skill_index: initialSkillIndex,
    tested_skills: [activeSkillCode],
    skill_consecutive_hits: {},
    skill_consecutive_misses: {},
    is_finished: false,
    history: []
  };
  return { session, question: initialQuestion };
}
function processAdaptiveAnswer(session, questionId, selectedOptionId, student) {
  const track = session.track || "Leitura";
  const orderedSkills = getOrderedSkillsForTrack(track);
  const question = findQuestionById(questionId) || COMPREHENSIVE_QUESTIONS.find((q) => q.id === questionId) || getQuestionsForSkill(orderedSkills[session.current_skill_index] || "L1")[0];
  const currentSkillCode = question?.skill_code || orderedSkills[session.current_skill_index] || "L1";
  const isCorrect = question ? question.correct_option_id === selectedOptionId || question.options.find((o) => o.id === selectedOptionId)?.text === question.options.find((o) => o.id === question.correct_option_id)?.text : false;
  session.history.push({
    question_id: questionId,
    skill_code: currentSkillCode,
    is_correct: isCorrect,
    timestamp: (/* @__PURE__ */ new Date()).toISOString()
  });
  if (isCorrect) {
    session.skill_consecutive_hits[currentSkillCode] = (session.skill_consecutive_hits[currentSkillCode] || 0) + 1;
    session.skill_consecutive_misses[currentSkillCode] = 0;
  } else {
    session.skill_consecutive_misses[currentSkillCode] = (session.skill_consecutive_misses[currentSkillCode] || 0) + 1;
    session.skill_consecutive_hits[currentSkillCode] = 0;
  }
  const currentHits = session.skill_consecutive_hits[currentSkillCode] || 0;
  const currentMisses = session.skill_consecutive_misses[currentSkillCode] || 0;
  const currentIdx = Math.max(0, orderedSkills.indexOf(currentSkillCode));
  let transitionNote = "";
  for (let i = 0; i < orderedSkills.length - 1; i++) {
    const k = orderedSkills[i];
    const kNext = orderedSkills[i + 1];
    const hitsK = session.skill_consecutive_hits[k] || 0;
    const missesKNext = session.skill_consecutive_misses[kNext] || 0;
    if (hitsK >= 2 && missesKNext >= 2) {
      session.is_finished = true;
      const nodeMastered = ATIVA_COMPETENCY_TREE.find((n) => n.code === k);
      const nodeProximal = ATIVA_COMPETENCY_TREE.find((n) => n.code === kNext);
      const determinedZdp = {
        mastered_skill: k,
        proximal_skill: kNext,
        new_level: nodeMastered?.level || student?.current_level || "Desbravador",
        score: 86,
        rationale: `Crit\xE9rio diagn\xF3stico atingido: o estudante dominou a compet\xEAncia ${k} (${nodeMastered?.name || ""}) com 2 acertos consecutivos e encontrou a fronteira da ZDP na compet\xEAncia posterior ${kNext} (${nodeProximal?.name || ""}) com 2 erros consecutivos. A compet\xEAncia a ser trabalhada em sala \xE9 ${kNext}.`
      };
      session.detected_zdp = determinedZdp;
      return { session, isFinished: true, determinedZdp, transitionNote: "MAPA conclu\xEDdo com fronteira de ZDP identificada!" };
    }
  }
  if (currentIdx === 0 && currentMisses >= 2) {
    session.is_finished = true;
    const baseCode = orderedSkills[0];
    const baseNode = ATIVA_COMPETENCY_TREE.find((n) => n.code === baseCode);
    const determinedZdp = {
      mastered_skill: "Partindo do Absoluto Zero",
      proximal_skill: baseCode,
      new_level: "Desbravador",
      score: 60,
      rationale: `Diagn\xF3stico de entrada: o estudante est\xE1 partindo do absoluto zero na Trilha de ${track}. A primeira compet\xEAncia essencial a ser trabalhada em sala com instru\xE7\xE3o assistida \xE9 ${baseCode} (${baseNode?.name || ""}).`
    };
    session.detected_zdp = determinedZdp;
    return {
      session,
      isFinished: true,
      determinedZdp,
      transitionNote: "Diagn\xF3stico inicial conclu\xEDdo: partindo do n\xEDvel base."
    };
  }
  if (currentIdx === orderedSkills.length - 1 && currentHits >= 2) {
    session.is_finished = true;
    const topCode = orderedSkills[orderedSkills.length - 1];
    const topNode = ATIVA_COMPETENCY_TREE.find((n) => n.code === topCode);
    const determinedZdp = {
      mastered_skill: topCode,
      proximal_skill: "Trilha Consolidada (Pleno Dom\xEDnio)",
      new_level: topNode?.level || "Astronauta",
      score: 100,
      rationale: `Excelente desempenho: o estudante dominou com louvor todas as compet\xEAncias avaliadas da Trilha de ${track}, culminando em ${topCode} (${topNode?.name || ""}).`
    };
    session.detected_zdp = determinedZdp;
    return {
      session,
      isFinished: true,
      determinedZdp,
      transitionNote: "Parab\xE9ns! Trilha dominada em n\xEDvel m\xE1ximo."
    };
  }
  let nextSkillCode = currentSkillCode;
  let nextSkillIndex = currentIdx;
  if (isCorrect) {
    if (currentHits === 1) {
      nextSkillCode = currentSkillCode;
      nextSkillIndex = currentIdx;
      transitionNote = `Acerto registrado! Confirmando dom\xEDnio na mesma compet\xEAncia (${currentSkillCode}).`;
    } else if (currentHits >= 2) {
      if (currentIdx < orderedSkills.length - 1) {
        nextSkillIndex = currentIdx + 1;
        nextSkillCode = orderedSkills[nextSkillIndex];
        transitionNote = `Dom\xEDnio confirmado em ${currentSkillCode}! Avan\xE7ando para compet\xEAncia posterior (${nextSkillCode}).`;
      }
    }
  } else {
    if (currentMisses === 1) {
      nextSkillCode = currentSkillCode;
      nextSkillIndex = currentIdx;
      transitionNote = `Quest\xE3o incorreta. Apresentando nova oportunidade na mesma compet\xEAncia (${currentSkillCode}).`;
    } else if (currentMisses >= 2) {
      if (currentIdx > 0) {
        nextSkillIndex = currentIdx - 1;
        nextSkillCode = orderedSkills[nextSkillIndex];
        transitionNote = `2 erros consecutivos em ${currentSkillCode}. Retornando para compet\xEAncia anterior (${nextSkillCode}) para identificar base.`;
      }
    }
  }
  if (nextSkillCode !== currentSkillCode) {
    if (session.skill_consecutive_hits[nextSkillCode] === void 0) {
      session.skill_consecutive_hits[nextSkillCode] = 0;
    }
    if (session.skill_consecutive_misses[nextSkillCode] === void 0) {
      session.skill_consecutive_misses[nextSkillCode] = 0;
    }
  }
  session.current_skill_index = nextSkillIndex;
  if (!session.tested_skills.includes(nextSkillCode)) {
    session.tested_skills.push(nextSkillCode);
  }
  const answeredQuestionIds = session.history.map((h) => h.question_id);
  const nextQuestion = getNextUnaskedQuestion(
    nextSkillCode,
    answeredQuestionIds,
    session.history.length
  );
  return {
    session,
    isFinished: false,
    nextQuestion,
    transitionNote
  };
}

// server/dataSanitizer.ts
import crypto from "crypto";
function sanitizeUser(user) {
  if (!user || typeof user !== "object") {
    return user;
  }
  const {
    temporaryPassword: _tp,
    password: _pw,
    passwordHash: _ph,
    passwordSalt: _ps,
    salt: _s,
    hash: _h,
    secret: _sec,
    demoFallbackHashes: _dfh,
    ...safeUser
  } = user;
  return safeUser;
}
function sanitizeUsers(users) {
  return (users || []).map((u) => sanitizeUser(u));
}
var SCRYPT_KEYLEN = 64;
var SCRYPT_PREFIX = "scrypt$";
function hashPasswordScrypt(plainPassword, saltHex) {
  const normalized = String(plainPassword || "").trim();
  const salt = saltHex || crypto.randomBytes(16).toString("hex");
  const derivedKey = crypto.scryptSync(normalized, salt, SCRYPT_KEYLEN);
  const hash = derivedKey.toString("hex");
  return {
    salt,
    hash,
    encoded: `${SCRYPT_PREFIX}${salt}$${hash}`
  };
}
function verifyPasswordScrypt(candidatePassword, storedEncodedHash, explicitSalt) {
  if (!candidatePassword || !storedEncodedHash) return false;
  const cleanCandidate = String(candidatePassword).trim();
  if (!cleanCandidate) return false;
  try {
    let salt = explicitSalt || "";
    let hashHex = "";
    if (typeof storedEncodedHash === "object") {
      if (storedEncodedHash.encoded && storedEncodedHash.encoded.startsWith(SCRYPT_PREFIX)) {
        const parts = storedEncodedHash.encoded.slice(SCRYPT_PREFIX.length).split("$");
        if (parts.length !== 2) return false;
        salt = parts[0];
        hashHex = parts[1];
      } else {
        salt = storedEncodedHash.salt || explicitSalt || "";
        hashHex = storedEncodedHash.hash || "";
      }
    } else if (storedEncodedHash.startsWith(SCRYPT_PREFIX)) {
      const parts = storedEncodedHash.slice(SCRYPT_PREFIX.length).split("$");
      if (parts.length !== 2) return false;
      salt = parts[0];
      hashHex = parts[1];
    } else {
      hashHex = storedEncodedHash;
    }
    if (!salt || !hashHex) return false;
    const storedBuffer = Buffer.from(hashHex, "hex");
    if (storedBuffer.length !== SCRYPT_KEYLEN) return false;
    const candidateBuffer = crypto.scryptSync(cleanCandidate, salt, SCRYPT_KEYLEN);
    if (candidateBuffer.length !== storedBuffer.length) return false;
    return crypto.timingSafeEqual(candidateBuffer, storedBuffer);
  } catch {
    return false;
  }
}
function isScryptEncoded(val) {
  return typeof val === "string" && val.startsWith(SCRYPT_PREFIX) && val.split("$").length === 3;
}
var SKILL_SEMANTIC_COLLISIONS = {
  H1: {
    strippedKey: "H1",
    codeA: "H01",
    descriptionA: "Reconhece e d\xE1 nome \xE0s emo\xE7\xF5es que sente",
    codeB: "H1",
    descriptionB: "\xC9 capaz de manter a aten\xE7\xE3o sustentada numa tarefa de sala de aula at\xE9 finaliz\xE1-la.",
    reason: "H01 (legado: reconhecimento emocional) diverge de H1 (matriz atual: aten\xE7\xE3o sustentada). H01 equivale semanticamente a H6.",
    semanticEquivalence: {
      H01: ["H6"],
      H1: ["H06"]
    }
  },
  H2: {
    strippedKey: "H2",
    codeA: "H02",
    descriptionA: "Percebe quais situa\xE7\xF5es despertam certas emo\xE7\xF5es",
    codeB: "H2",
    descriptionB: "\xC9 capaz de inibir comportamentos impulsivos, aguardar a vez de falar e seguir combinados.",
    reason: "H02 (gatilhos emocionais) diverge de H2 (controle inibit\xF3rio e combinados). Mantidos distintos."
  },
  H6: {
    strippedKey: "H6",
    codeA: "H06",
    descriptionA: "Capaz de sustentar sua aten\xE7\xE3o at\xE9 terminar uma atividade",
    codeB: "H6",
    descriptionB: "Consegue reconhecer e nomear emo\xE7\xF5es que sente (alegria, medo, raiva, tristeza, ansiedade).",
    reason: "H06 (legado: aten\xE7\xE3o sustentada) diverge de H6 (matriz atual: nomear emo\xE7\xF5es). H06 equivale semanticamente a H1.",
    semanticEquivalence: {
      H06: ["H1"],
      H6: ["H01"]
    }
  },
  H7: {
    strippedKey: "H7",
    codeA: "H07",
    descriptionA: "Aplica estrat\xE9gias para controlar o efeito das diferentes emo\xE7\xF5es em seu comportamento",
    codeB: "H7",
    descriptionB: "Consegue reconhecer e nomear as emo\xE7\xF5es que os colegas e adultos est\xE3o demonstrando sentir.",
    reason: "H07 (autorregula\xE7\xE3o emocional) diverge de H7 (empatia / leitura emocional de terceiros). Mantidos distintos."
  },
  MA7: {
    strippedKey: "MA7",
    codeA: "MA07",
    descriptionA: "Conta, representa e grafa n\xFAmeros naturais at\xE9 20 na reta num\xE9rica.",
    codeB: "MA7",
    descriptionB: "Conta, representa e grafa n\xFAmeros naturais at\xE9 100 na reta num\xE9rica.",
    reason: "MA07 cobre reta num\xE9rica at\xE9 20, enquanto MA7 amplia para at\xE9 100. Preservados como entradas distintas com reconcilia\xE7\xE3o expl\xEDcita para busca.",
    semanticEquivalence: {
      MA7: ["MA07"],
      MA07: ["MA7"]
    }
  },
  D1: {
    strippedKey: "D1",
    codeA: "D01",
    descriptionA: "Observa, descreve e classifica elementos da natureza viva e n\xE3o viva.",
    codeB: "D1",
    descriptionB: "Identifica caracter\xEDsticas dos seres vivos e dos elementos do ambiente ao redor.",
    reason: "D01 e D1 apresentam descri\xE7\xF5es pedag\xF3gicas distintas na trilha Descoberta; c\xF3digos preservados separadamente sem sobrescrita.",
    semanticEquivalence: {
      D1: ["D01"],
      D01: ["D1"]
    }
  }
};
var PROTECTED_COLLISION_CODES = new Set(
  Object.values(SKILL_SEMANTIC_COLLISIONS).flatMap((c) => [c.codeA, c.codeB])
);
function normalizeSkillCode(code) {
  if (!code) return "";
  const clean = String(code).trim().toUpperCase();
  if (!clean) return "";
  if (PROTECTED_COLLISION_CODES.has(clean)) {
    return clean;
  }
  return clean.replace(/^([A-Z]+)0*(\d+)$/, "$1$2");
}
function getReconciledSkillCodes(code) {
  const canonical = normalizeSkillCode(code);
  if (!canonical) return [];
  const result = /* @__PURE__ */ new Set([canonical]);
  for (const collision of Object.values(SKILL_SEMANTIC_COLLISIONS)) {
    if (collision.semanticEquivalence?.[canonical]) {
      for (const eq of collision.semanticEquivalence[canonical]) {
        result.add(eq);
      }
    }
  }
  return Array.from(result);
}
function deduceTrackFromSkillCode(code, explicitTrack) {
  if (explicitTrack) {
    if (/vida|habilidade/i.test(explicitTrack)) return "Habilidades para a Vida";
    if (/matem/i.test(explicitTrack)) return "Matem\xE1tica";
    if (/leitura/i.test(explicitTrack)) return "Leitura";
    if (/reda|escrita/i.test(explicitTrack)) return "Reda\xE7\xE3o";
    if (/ingl/i.test(explicitTrack)) return "Ingl\xEAs";
    if (/desc/i.test(explicitTrack)) return "Descoberta";
  }
  const clean = String(code || "").trim().toUpperCase();
  if (clean.startsWith("H")) return "Habilidades para a Vida";
  if (clean.startsWith("L")) return "Leitura";
  if (clean.startsWith("MA") || clean.startsWith("MB") || clean.startsWith("MC")) return "Matem\xE1tica";
  if (clean.startsWith("E")) return "Reda\xE7\xE3o";
  if (clean.startsWith("I")) return "Ingl\xEAs";
  if (clean.startsWith("D")) return "Descoberta";
  return "Habilidades para a Vida";
}
function normalizeDescriptionForCompare(text) {
  return String(text || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
}
function computeTokenSimilarity(a, b) {
  const tokensA = new Set(normalizeDescriptionForCompare(a).split(" ").filter((w) => w.length > 2));
  const tokensB = new Set(normalizeDescriptionForCompare(b).split(" ").filter((w) => w.length > 2));
  if (tokensA.size === 0 || tokensB.size === 0) return 0;
  let intersection = 0;
  for (const t of tokensA) {
    if (tokensB.has(t)) intersection++;
  }
  return intersection / Math.min(tokensA.size, tokensB.size);
}
function sanitizeCompetencyCatalog(rawRecords, options = {}) {
  const { logReport = true } = options;
  const exactGroups = /* @__PURE__ */ new Map();
  for (const row of rawRecords || []) {
    const rawCode = String(row["Compet\xEAncia"] || row.Competencia || "").trim().toUpperCase();
    if (!rawCode) continue;
    const desc = sanitizePresentationText(
      String(row["Descri\xE7\xE3o da compet\xEAncia"] || row.Descricao_da_competencia || "").trim()
    );
    const skilId = String(row["Skil ID"] || row.Skil_ID || "").trim();
    const resId = String(row.ID || "").trim();
    let grp = exactGroups.get(rawCode);
    if (!grp) {
      grp = {
        rawCode,
        count: 0,
        descriptions: /* @__PURE__ */ new Map(),
        skilIds: /* @__PURE__ */ new Set(),
        resourceIds: /* @__PURE__ */ new Set()
      };
      exactGroups.set(rawCode, grp);
    }
    grp.count++;
    if (desc) grp.descriptions.set(desc, (grp.descriptions.get(desc) || 0) + 1);
    if (skilId) grp.skilIds.add(skilId);
    if (resId) grp.resourceIds.add(resId);
  }
  const strippedBuckets = /* @__PURE__ */ new Map();
  for (const rawCode of exactGroups.keys()) {
    const stripped = rawCode.replace(/^([A-Z]+)0*(\d+)$/, "$1$2");
    const arr = strippedBuckets.get(stripped) || [];
    arr.push(rawCode);
    strippedBuckets.set(stripped, arr);
  }
  const inconsistencies = [];
  const dynamicallyProtected = new Set(PROTECTED_COLLISION_CODES);
  for (const [strippedKey, rawCodes] of strippedBuckets.entries()) {
    if (rawCodes.length <= 1) continue;
    const knownCollision = SKILL_SEMANTIC_COLLISIONS[strippedKey];
    const codeSummaries = rawCodes.sort().map((rc) => {
      const grp = exactGroups.get(rc);
      const descs = Array.from(grp.descriptions.keys());
      return {
        code: rc,
        canonicalCode: normalizeSkillCode(rc),
        count: grp.count,
        descriptions: descs
      };
    });
    if (knownCollision) {
      inconsistencies.push({
        strippedKey,
        type: "SEMANTIC_COLLISION",
        codes: codeSummaries,
        resolution: knownCollision.reason
      });
    } else {
      const descA = codeSummaries[0]?.descriptions[0] || "";
      const descB = codeSummaries[1]?.descriptions[0] || "";
      const sim = computeTokenSimilarity(descA, descB);
      if (sim < 0.45 && descA && descB) {
        for (const rc of rawCodes) dynamicallyProtected.add(rc);
        inconsistencies.push({
          strippedKey,
          type: "SEMANTIC_COLLISION",
          codes: codeSummaries.map((cs) => ({ ...cs, canonicalCode: cs.code })),
          resolution: `Colis\xE3o sem\xE2ntica detectada automaticamente (similaridade=${sim.toFixed(2)}). C\xF3digos preservados separadamente sem sobrescrita.`
        });
      } else {
        inconsistencies.push({
          strippedKey,
          type: "LEADING_ZERO_ALIAS",
          codes: codeSummaries,
          resolution: `Mesma compet\xEAncia normalizada para c\xF3digo can\xF4nico "${strippedKey}" (aliases preservados: ${rawCodes.join(", ")}).`
        });
      }
    }
  }
  const byCode = /* @__PURE__ */ new Map();
  for (const [rawCode, grp] of exactGroups.entries()) {
    const canonicalCode = dynamicallyProtected.has(rawCode) ? rawCode : normalizeSkillCode(rawCode);
    const sortedDescs = Array.from(grp.descriptions.entries()).sort(
      (a, b) => b[1] - a[1] || b[0].length - a[0].length
    );
    const bestDesc = sortedDescs[0]?.[0] || "";
    const strippedKey = rawCode.replace(/^([A-Z]+)0*(\d+)$/, "$1$2");
    const isCollision = dynamicallyProtected.has(rawCode) || Boolean(SKILL_SEMANTIC_COLLISIONS[strippedKey]);
    const reconciledAliases = getReconciledSkillCodes(canonicalCode).filter((c) => c !== canonicalCode);
    const existing = byCode.get(canonicalCode);
    if (!existing) {
      const track = deduceTrackFromSkillCode(canonicalCode);
      byCode.set(canonicalCode, {
        code: canonicalCode,
        normalizedCode: canonicalCode,
        aliases: rawCode !== canonicalCode ? [rawCode] : [],
        name: `${canonicalCode} - ${bestDesc ? bestDesc.length > 60 ? `${bestDesc.slice(0, 57)}...` : bestDesc : canonicalCode}`,
        description: bestDesc,
        track,
        level: "Desbravador",
        skil_ids: Array.from(grp.skilIds),
        resource_ids: Array.from(grp.resourceIds),
        hasSemanticCollision: isCollision,
        reconciledSemanticAliases: reconciledAliases
      });
    } else {
      if (rawCode !== canonicalCode && !existing.aliases.includes(rawCode)) {
        existing.aliases.push(rawCode);
      }
      if (bestDesc.length > existing.description.length) {
        existing.description = bestDesc;
        existing.name = `${canonicalCode} - ${bestDesc.length > 60 ? `${bestDesc.slice(0, 57)}...` : bestDesc}`;
      }
      for (const s of grp.skilIds) {
        if (!existing.skil_ids.includes(s)) existing.skil_ids.push(s);
      }
      for (const r of grp.resourceIds) {
        if (!existing.resource_ids.includes(r)) existing.resource_ids.push(r);
      }
    }
  }
  const catalog = Array.from(byCode.values());
  if (logReport && inconsistencies.length > 0) {
    const collisions = inconsistencies.filter((i) => i.type === "SEMANTIC_COLLISION");
    const aliases = inconsistencies.filter((i) => i.type === "LEADING_ZERO_ALIAS");
    console.warn(
      `
[DataSanitizer][Compet\xEAncias] Relat\xF3rio de Auditoria: ${rawRecords.length} linhas -> ${catalog.length} compet\xEAncias can\xF4nicas \xFAnicas.`
    );
    console.warn(
      `[DataSanitizer][Compet\xEAncias] Colis\xF5es sem\xE2nticas preservadas (${collisions.length}):`
    );
    for (const c of collisions) {
      const summary = c.codes.map((x) => `${x.code}="${(x.descriptions[0] || "").slice(0, 55)}"`).join("  \u2260  ");
      console.warn(`  \u2022 [${c.strippedKey}] ${summary} => ${c.resolution}`);
    }
    if (aliases.length > 0) {
      console.info(
        `[DataSanitizer][Compet\xEAncias] Aliases de zero \xE0 esquerda unificados (${aliases.length}): ${aliases.map((a) => `${a.codes.map((x) => x.code).join(" <-> ")} => ${a.strippedKey}`).join("; ")}`
      );
    }
  }
  return {
    catalog,
    byCode,
    rawRowCount: rawRecords.length,
    deduplicatedCount: catalog.length,
    inconsistencies
  };
}
function sanitizePresentationText(input) {
  if (!input || typeof input !== "string") return "";
  let text = input;
  text = text.replace(/\b([Dd])o\s+Alicerce\b/g, "$1a ATIVA").replace(/\b([Nn])o\s+Alicerce\b/g, "$1a ATIVA").replace(/\b([Pp])elo\s+Alicerce\b/g, "$1ela ATIVA").replace(/\b([Aa])o\s+Alicerce\b/g, (_, a) => a === "A" ? "\xC0 ATIVA" : "\xE0 ATIVA").replace(/\b([Oo])\s+Alicerce\b/g, (_, o) => o === "O" ? "A ATIVA" : "a ATIVA").replace(/\bAlicerce\b/gi, "ATIVA");
  const nonSchoolPoloLookahead = "(?!\\s+(?:norte|sul|magn[e\xE9]tic[oa]s?|aqu[a\xE1]tic[oa]|positiv[oa]|negativ[oa]|econ[o\xF4]mic[oa]|industrial|tecnol[o\xF3]gic[oa]|cultural|tur[i\xED]stic[oa]))";
  text = text.replace(new RegExp(`\\b([Nn])o\\s+[Pp]olo\\b${nonSchoolPoloLookahead}`, "g"), "$1a Escola/Sala").replace(new RegExp(`\\b([Dd])o\\s+[Pp]olo\\b${nonSchoolPoloLookahead}`, "g"), "$1a Escola/Sala").replace(new RegExp(`\\b([Pp])elo\\s+[Pp]olo\\b${nonSchoolPoloLookahead}`, "g"), "$1ela Escola/Sala").replace(
    new RegExp(`\\b([Aa])o\\s+[Pp]olo\\b${nonSchoolPoloLookahead}`, "g"),
    (_, a) => a === "A" ? "\xC0 Escola/Sala" : "\xE0 Escola/Sala"
  ).replace(
    new RegExp(`\\b([Oo])\\s+[Pp]olo\\b${nonSchoolPoloLookahead}`, "g"),
    (_, o) => o === "O" ? "A Escola/Sala" : "a Escola/Sala"
  ).replace(
    new RegExp(`\\b([Ss])eu\\s+[Pp]olo\\b${nonSchoolPoloLookahead}`, "g"),
    (_, s) => s === "S" ? "Sua Escola/Sala" : "sua Escola/Sala"
  ).replace(
    new RegExp(`\\b([Pp])r[\xF3o]prio\\s+[Pp]olo\\b${nonSchoolPoloLookahead}`, "g"),
    (_, p) => p === "P" ? "Pr\xF3pria Escola/Sala" : "pr\xF3pria Escola/Sala"
  ).replace(new RegExp(`\\b[Pp]olo\\b${nonSchoolPoloLookahead}`, "g"), "Escola/Sala");
  const protectedTokens = [];
  const protect = (match) => {
    const token = `__LIDER_KEEP_${protectedTokens.length}__`;
    protectedTokens.push(match);
    return token;
  };
  const nonTeacherLiderPatterns = [
    /\b(?:um|uma|o|a|como|ser|ser[aá]|escolh\w+|eleg\w+|design\w+|nome\w+|defin\w+|haver\s+um)\s+l[ií]der\s+(?:da|do|de|em|por|para)\s+(?:cada\s+)?(?:equipe|grupo|dupla|time|turma|trio|jogo|brincadeira|rodada|expedi[çc][ãa]o|miss[ãa]o|projeto)\b/gi,
    /\bl[ií]der(?:es)?\s+(?:da|do|de|em|por)\s+(?:cada\s+)?(?:equipe|grupo|dupla|time|turma|trio|jogo|brincadeira|rodada|comunidade|tribo|aldeia|movimento|na[çc][ãa]o|pa[ií]s|equipes|grupos)\b/gi,
    /\bl[ií]der(?:es)?\s+(?:ind[ií]genas?|comunit[aá]ri[oa]s?|mundiais?|pol[ií]tic[oa]s?|hist[oó]ric[oa]s?|religios[oa]s?|estudiant(?:is|il)|juveni(?:s|l)|esportiv[oa]s?|ambientais?)\b/gi,
    /\b(?:papel|fun[çc][ãa]o|posto|cargo|figura)\s+de\s+l[ií]der\b/gi,
    /\b(?:cada\s+(?:grupo|equipe|dupla|time)\s+(?:ter[aá]|deve\s+ter|escolh\w+|eleg\w+|indica\w*|define|nomeia)\s+(?:um|uma|seu|sua)\s+)l[ií]der\b/gi
  ];
  for (const rx of nonTeacherLiderPatterns) {
    text = text.replace(rx, protect);
  }
  text = text.replace(
    /\balunos\s+e\s+l[ií]deres\b/gi,
    (m) => m[0] === "A" ? "Alunos e Professores(as)" : "alunos e professores(as)"
  ).replace(
    /\b([Oo])\(a\)\s+[Ll][ií]der\b/g,
    (_, o) => o === "O" ? "O(A) Professor(a)" : "o(a) Professor(a)"
  ).replace(
    /\b([Pp])elo\s+[Ll][ií]der\b/g,
    (_, p) => p === "P" ? "Pelo(a) Professor(a)" : "pelo(a) Professor(a)"
  ).replace(
    /\b([Aa])o\s+[Ll][ií]der\b/g,
    (_, a) => a === "A" ? "Ao(\xC0) Professor(a)" : "ao(\xE0) Professor(a)"
  ).replace(
    /\b([Dd])o\s+[Ll][ií]der\b/g,
    (_, d) => d === "D" ? "Do(a) Professor(a)" : "do(a) Professor(a)"
  ).replace(
    /\b([Cc])om\s+o\s+[Ll][ií]der\b/g,
    (_, c) => c === "C" ? "Com o(a) Professor(a)" : "com o(a) Professor(a)"
  ).replace(
    /\b([Oo])\s+[Ll][ií]der\b/g,
    (_, o) => o === "O" ? "O(A) Professor(a)" : "o(a) Professor(a)"
  ).replace(/,\s*[Ll][ií]der([!?.])/g, ", Professor(a)$1").replace(/\bL[ií]der(?=\s*[:!?,]|\s+(?:dever[aá]|pode|irá|ira|vai|fala|explica|orienta|auxilia|medeia|conduz|apresenta|distribui|verifica|corrige|observa|pergunta|pede))/g, "Professor(a)");
  text = text.replace(/__LIDER_KEEP_(\d+)__/g, (_, idx) => protectedTokens[Number(idx)] ?? "");
  return text;
}
function detectRequiresPrintableSheet(...texts) {
  const combined = texts.filter(Boolean).join(" ");
  if (!combined) return false;
  return /\b(?:pdf|imprima|anexos?|cartelas?|ca[çc]a[\s-]?palavras?)\b/i.test(combined);
}
function normalizeStudentGroupSize(raw) {
  const cleaned = String(raw || "").trim();
  if (!cleaned) {
    return { primary: "PEQUENOS_GRUPOS" /* PEQUENOS_GRUPOS */, all: ["PEQUENOS_GRUPOS" /* PEQUENOS_GRUPOS */] };
  }
  const parts = cleaned.split(/[;,/]/).map((p) => p.trim().toLowerCase()).filter(Boolean);
  const found = [];
  const pushUnique = (val) => {
    if (!found.includes(val)) found.push(val);
  };
  for (const part of parts) {
    if (part === "1" || /\bindividual\b/.test(part)) {
      pushUnique("INDIVIDUAL" /* INDIVIDUAL */);
    } else if (part === "2" || /\bduplas?\b|\bpares?\b/.test(part)) {
      pushUnique("DUPLA" /* DUPLA */);
    } else if (/3\s*ou\s*mais|pequenos?\s*grupos?|trios?|equipes?|grupos?/.test(part)) {
      pushUnique("PEQUENOS_GRUPOS" /* PEQUENOS_GRUPOS */);
    } else if (/turma|coletiv|roda|sala/.test(part)) {
      pushUnique("TURMA" /* TURMA */);
    }
  }
  if (found.length === 0) {
    pushUnique("PEQUENOS_GRUPOS" /* PEQUENOS_GRUPOS */);
  }
  const priorityOrder = [
    "PEQUENOS_GRUPOS" /* PEQUENOS_GRUPOS */,
    "DUPLA" /* DUPLA */,
    "INDIVIDUAL" /* INDIVIDUAL */,
    "TURMA" /* TURMA */
  ];
  const primary = found.length === 1 ? found[0] : priorityOrder.find((p) => found.includes(p)) || found[0];
  return { primary, all: found };
}
function isValidExternalLink(link) {
  if (!link || typeof link !== "string") return false;
  const clean = link.trim();
  if (!clean || clean === "-" || clean.toLowerCase() === "n/a" || clean.toLowerCase() === "nenhum") {
    return false;
  }
  return /^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(clean) || /^www\.[^\s/$.?#].[^\s]*$/i.test(clean);
}
function extractYoutubeVideoId(url) {
  if (!url) return void 0;
  const match = url.match(
    /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|v\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/i
  );
  return match ? match[1] : void 0;
}
function extractMediaResources(...sources) {
  const seenUrls = /* @__PURE__ */ new Set();
  const resources = [];
  const urlRegex = /(https?:\/\/[^\s<>"')\]};,]+|www\.[^\s<>"')\]};,]+)/gi;
  for (const source of sources) {
    const rawText = typeof source === "string" ? source : source && typeof source === "object" ? String(source.text || "") : "";
    const labelHint = source && typeof source === "object" && source.labelHint ? source.labelHint : void 0;
    if (!rawText || !rawText.trim()) continue;
    let match;
    while ((match = urlRegex.exec(rawText)) !== null) {
      let candidate = match[1].trim().replace(/[.,;:!?)]+$/, "");
      if (/^www\./i.test(candidate)) {
        candidate = `https://${candidate}`;
      }
      if (!isValidExternalLink(candidate)) continue;
      const normalizedKey = candidate.toLowerCase();
      if (seenUrls.has(normalizedKey)) continue;
      seenUrls.add(normalizedKey);
      const youtubeId = extractYoutubeVideoId(candidate);
      if (youtubeId) {
        resources.push({
          type: "youtube",
          url: candidate,
          youtubeId,
          label: labelHint || "V\xEDdeo de Apoio (YouTube)"
        });
      } else if (/(?:drive\.google\.com|docs\.google\.com)/i.test(candidate)) {
        resources.push({
          type: "drive",
          url: candidate,
          label: labelHint || "Material / Folha no Google Drive"
        });
      } else {
        resources.push({
          type: "link",
          url: candidate,
          label: labelHint || "Recurso Pedag\xF3gico Externo"
        });
      }
    }
  }
  return resources;
}
function normalizeStepTitleToEtapa(rawHeader, stepNumber) {
  const clean = String(rawHeader || "").replace(/[:—\-–\s]+$/, "").trim();
  let durationMinutes;
  const durMatch = clean.match(/\((\d+)\s*min(?:utos?)?\)/i);
  if (durMatch) {
    const parsed = parseInt(durMatch[1], 10);
    if (!isNaN(parsed) && parsed > 0) {
      durationMinutes = parsed;
    }
  }
  const remainder = clean.replace(
    /^(?:(?:PRIMEIR[OA]|SEGUND[OA]|TERCEIR[OA]|QUART[OA]|QUINT[OA]|SEXT[OA]|S[EÉ]TIM[OA]|[UÚ]LTIM[OA]|\d+[ºo°ªa]?)\s+(?:MOMENTO|PARTE|ETAPA|FASE|PASSO)|(?:MOMENTO|PARTE|ETAPA|FASE|PASSO)\s+(?:\d+|[IVXLCDM]+))/i,
    ""
  ).replace(/\(\d+\s*min(?:utos?)?\)/gi, "").replace(/^[:—\-–\s]+/, "").trim();
  const baseTitle = remainder ? `Etapa ${stepNumber} \u2014 ${remainder}` : `Etapa ${stepNumber}`;
  return {
    title: baseTitle,
    durationMinutes
  };
}
function parseStructuredActivityObjectives(rawText, extra) {
  const sanitizedRaw = sanitizePresentationText(String(rawText || "").trim());
  let summary = sanitizePresentationText(String(extra?.resumo || "").trim());
  if (/Atividade estruturada para o Momento/i.test(summary)) {
    summary = "";
  }
  let preparation = sanitizePresentationText(String(extra?.preparacao || "").trim());
  let objective = sanitizePresentationText(String(extra?.objetivo || "").trim());
  let description = "";
  const moments = [];
  const execution_steps = [];
  const variations = {};
  const variationNotes = [];
  if (sanitizedRaw) {
    const variationRegex = /(?:^|\n|\.\s+)\s*((?:Varia[çc][ãa]o|Adapta[çc][ãa]o|Sugest[ãa]o\s+para|Para\s+(?:turmas?\s+d[eo]|alunos?\s+d[eo]|[oa])\s*)\s*(?:G1|G2|GA)(?:\s*[/e,&-]\s*(?:G1|G2|GA))*\s*[:—\-–]?\s*[^\n]+(?:\n(?!(?:OBJETIVOS?|RESUMO|PREPARA[ÇC][ÃA]O|DESCRI[ÇC][ÃA]O|Varia[çc][ãa]o|Adapta[çc][ãa]o|\d+[ºo°ªa]\s+MOMENTO|MOMENTO\s+\d+|PRIMEIR[OA]|SEGUND[OA]|TERCEIR[OA]|QUART[OA]|QUINT[OA]))[^\n]+)*)/gi;
    let vMatch;
    while ((vMatch = variationRegex.exec(sanitizedRaw)) !== null) {
      const fullBlock = vMatch[1].trim();
      if (!fullBlock) continue;
      variationNotes.push(fullBlock);
      const headerSlice = fullBlock.slice(0, 45).toUpperCase();
      if (/\bG1\b/.test(headerSlice)) {
        variations.G1 = variations.G1 ? `${variations.G1}
${fullBlock}` : fullBlock;
      }
      if (/\bG2\b/.test(headerSlice)) {
        variations.G2 = variations.G2 ? `${variations.G2}
${fullBlock}` : fullBlock;
      }
      if (/\bGA\b/.test(headerSlice)) {
        variations.GA = variations.GA ? `${variations.GA}
${fullBlock}` : fullBlock;
      }
    }
    if (variationNotes.length === 0 && /\b(G1|G2|GA)\b/.test(sanitizedRaw)) {
      const inlineRegex = /(?:^|\n|\.\s+)([^.\n]*(?:Varia[çc][ãa]o|Adapta[çc][ãa]o|Para\s+(?:o|a|alunos?\s+d[eo]|turmas?\s+d[eo]))[^.\n]*\b(G1|G2|GA)\b[^.\n]*\.?)/gi;
      let iv;
      while ((iv = inlineRegex.exec(sanitizedRaw)) !== null) {
        const sentence = iv[1].trim();
        const groupTag = iv[2].toUpperCase();
        variationNotes.push(sentence);
        variations[groupTag] = variations[groupTag] ? `${variations[groupTag]}
${sentence}` : sentence;
      }
    }
    if (variationNotes.length > 0) {
      variations.notes = Array.from(new Set(variationNotes));
    }
    const sectionRegex = /(?:^|[\n.\s])\s*(OBJETIVOS?|RESUMO|PREPARA[ÇC][ÃA]O(?:\s+PR[ÉE]VIA)?(?:\s*\([^)]*\))?|DESCRI[ÇC][ÃA]O(?:\s+DA\s+ATIVIDADE)?)(?:\s*:|\s*(?=\n))/gi;
    let sMatch;
    const sections = [];
    while ((sMatch = sectionRegex.exec(sanitizedRaw)) !== null) {
      sections.push({
        header: sMatch[1].toUpperCase(),
        start: sMatch.index,
        headerEnd: sectionRegex.lastIndex
      });
    }
    if (sections.length > 0) {
      for (let i = 0; i < sections.length; i++) {
        const curr = sections[i];
        const nextStart = i + 1 < sections.length ? sections[i + 1].start : sanitizedRaw.length;
        const sectionContent = sanitizedRaw.slice(curr.headerEnd, nextStart).trim();
        const h = curr.header;
        if (/RESUMO/i.test(h)) {
          if (!summary) summary = sectionContent;
        } else if (/PREPARA/i.test(h)) {
          if (!preparation) preparation = sectionContent;
        } else if (/OBJETIVO/i.test(h)) {
          if (!objective) objective = sectionContent;
        } else if (/DESCRI/i.test(h)) {
          description = description ? `${description}

${sectionContent}` : sectionContent;
        }
      }
    } else {
      if (!objective) objective = sanitizedRaw;
    }
    const textForMoments = description || sanitizedRaw;
    const momentRegex = /(?:^|\n|(?<=\.\s+))\s*((?:(?:PRIMEIR[OA]|SEGUND[OA]|TERCEIR[OA]|QUART[OA]|QUINT[OA]|SEXT[OA]|S[EÉ]TIM[OA]|[UÚ]LTIM[OA]|1[ºo°ªa]|2[ºo°ªa]|3[ºo°ªa]|4[ºo°ªa]|5[ºo°ªa])\s+(?:MOMENTO|PARTE|ETAPA|FASE|PASSO)|(?:MOMENTO|PARTE|ETAPA|FASE|PASSO)\s+(?:\d+|[IVXLCDM]+)|Primeir[oa]\s+(?:momento|parte|etapa|fase|passo)|Segund[oa]\s+(?:momento|parte|etapa|fase|passo)|Terceir[oa]\s+(?:momento|parte|etapa|fase|passo)|Quart[oa]\s+(?:momento|parte|etapa|fase|passo)|Quint[oa]\s+(?:momento|parte|etapa|fase|passo)|[UÚ]ltim[oa]\s+(?:momento|parte|etapa|fase|passo))(?:(?:\s*[—\-–]\s*revis[ãa]o\s+(?:de|do)\s+conte[úu]do)?[^\n:]*?(?:\([^)]*min[^)]*\)|[:—\-–]))?)/gi;
    let mMatch;
    const mIndices = [];
    while ((mMatch = momentRegex.exec(textForMoments)) !== null) {
      const matchedTitle = mMatch[1].trim();
      const matchIndex = mMatch.index + (mMatch[0].length - mMatch[1].length);
      const prefix = textForMoments.slice(Math.max(0, matchIndex - 30), matchIndex).toLowerCase();
      if (/\b(no|neste|num|do|da|nesse|durante\s+o|ap[oó]s\s+o|finalizado\s+o|ao\s+final\s+do)\s+$/i.test(prefix)) {
        continue;
      }
      const postChar = textForMoments.slice(matchIndex + matchedTitle.length, matchIndex + matchedTitle.length + 5);
      if (!/[:—\-–]|\([^)]*min/i.test(matchedTitle) && /^[,.]/.test(postChar.trim())) {
        continue;
      }
      mIndices.push({
        title: matchedTitle,
        index: matchIndex,
        end: matchIndex + matchedTitle.length
      });
    }
    if (mIndices.length > 0) {
      const introBeforeFirstStep = textForMoments.slice(0, mIndices[0].index).trim();
      if (introBeforeFirstStep && !summary && introBeforeFirstStep.length >= 15) {
        summary = introBeforeFirstStep.replace(/^(?:DESCRI[ÇC][ÃA]O(?:\s+DA\s+ATIVIDADE)?\s*:\s*)/i, "").trim();
      }
      for (let i = 0; i < mIndices.length; i++) {
        const curr = mIndices[i];
        const nextStart = i + 1 < mIndices.length ? mIndices[i + 1].index : textForMoments.length;
        let body = textForMoments.slice(curr.end, nextStart).trim();
        body = body.replace(/^[:—\-–\s]+/, "");
        const stepNumber = i + 1;
        const normalizedStep = normalizeStepTitleToEtapa(curr.title, stepNumber);
        execution_steps.push({
          stepNumber,
          title: normalizedStep.title,
          durationMinutes: normalizedStep.durationMinutes,
          instruction: body
        });
        moments.push({
          title: normalizedStep.title,
          text: body
        });
      }
    } else if (description && description.length > 20) {
      execution_steps.push({
        stepNumber: 1,
        title: "Etapa 1 \u2014 Desenvolvimento Pr\xE1tico da Atividade",
        instruction: description
      });
      moments.push({
        title: "Etapa 1 \u2014 Desenvolvimento Pr\xE1tico da Atividade",
        text: description
      });
    }
  }
  let cleanObjective = objective || summary || sanitizedRaw;
  if (execution_steps.length > 0 && cleanObjective === sanitizedRaw) {
    const firstStepMarker = sanitizedRaw.search(
      /(?:PRIMEIR[OA]|1[ºo°ªa]|MOMENTO\s+1|ETAPA\s+1)\s+(?:MOMENTO|PARTE|ETAPA|FASE|PASSO)/i
    );
    if (firstStepMarker > 10) {
      cleanObjective = sanitizedRaw.slice(0, firstStepMarker).trim();
    } else if (summary) {
      cleanObjective = summary;
    } else {
      cleanObjective = execution_steps[0].instruction.split(/\.\s+/)[0] + ".";
    }
  }
  const cleanDescription = summary || cleanObjective;
  return {
    objective: cleanObjective,
    summary: summary || cleanObjective,
    preparation,
    description: cleanDescription,
    moments,
    execution_steps,
    variations,
    rawFallback: sanitizedRaw
  };
}
var DESCOBERTA_SWAPPED_PAIRS = [
  {
    label: "Ci\xEAncias Humanas: C\xE1psula do Tempo (021..030) <-> Cartografia (031..040)",
    startA: 21,
    endA: 30,
    startB: 31,
    endB: 40,
    invertedMarkerInA: /^Constru[çc][ãa]o do Mapa/i,
    invertedMarkerInB: /^Oficina do Artefato/i
  },
  {
    label: "Cidadania e Direitos: Assembleia Cidad\xE3 (041..050) <-> Produ\xE7\xE3o de Manifesto (051..060)",
    startA: 41,
    endA: 50,
    startB: 51,
    endB: 60,
    invertedMarkerInA: /^Oficina de Engajamento/i,
    invertedMarkerInB: /^Debate e Formula[çc][ãa]o/i
  },
  {
    label: "Arte e Cultura: Releitura Viva (061..070) <-> Oficina de Ritmos (071..080)",
    startA: 61,
    endA: 70,
    startB: 71,
    endB: 80,
    invertedMarkerInA: /^Luthieria de Sucata/i,
    invertedMarkerInB: /^Ateli[êe] de Releitura/i
  },
  {
    label: "Sa\xFAde: Investigadores da Nutri\xE7\xE3o (081..090) <-> Campanha de Conscientiza\xE7\xE3o (091..100)",
    startA: 81,
    endA: 90,
    startB: 91,
    endB: 100,
    invertedMarkerInA: /^Ag[êe]ncia de Sa[úu]de/i,
    invertedMarkerInB: /^Leitura de R[óo]tulos/i
  },
  {
    label: "Esporte: Inven\xE7\xE3o Esportiva (101..110) <-> Olimp\xEDadas Adaptadas (111..120)",
    startA: 101,
    endA: 110,
    startB: 111,
    endB: 120,
    invertedMarkerInA: /^Competi[çc][ãa]o Saud[áa]vel/i,
    invertedMarkerInB: /^Laborat[óo]rio de Regras/i
  },
  {
    label: "Bem-estar: Di\xE1rio de Bordo das Emo\xE7\xF5es (121..130) <-> Pr\xE1ticas Corporais (131..140)",
    startA: 121,
    endA: 130,
    startB: 131,
    endB: 140,
    invertedMarkerInA: /^Sess[ãa]o Guiada/i,
    invertedMarkerInB: /^Mapeamento Pessoal/i
  },
  {
    label: "Sustentabilidade: Upcycling (141..150) <-> Horta Escolar (151..160)",
    startA: 141,
    endA: 150,
    startB: 151,
    endB: 160,
    invertedMarkerInA: /^M[ãa]os na Terra/i,
    invertedMarkerInB: /^Ateli[êe] Sustent[áa]vel/i
  },
  {
    label: "Astronomia: Engenharia Espacial Maker (161..170) <-> Simula\xE7\xF5es C\xF3smicas (171..180)",
    startA: 161,
    endA: 170,
    startB: 171,
    endB: 180,
    invertedMarkerInA: /^Laborat[óo]rio de Simula[çc][ãa]o/i,
    invertedMarkerInB: /^Constru[çc][ãa]o do Prot[óo]tipo/i
  },
  {
    label: "Tecnologia: Pensamento Computacional (181..190) <-> Cultura Maker (191..200)",
    startA: 181,
    endA: 190,
    startB: 191,
    endB: 200,
    invertedMarkerInA: /^Montagem e Itera[çc][ãa]o/i,
    invertedMarkerInB: /^Codificando a Solu[çc][ãa]o/i
  },
  {
    label: "Empreendedorismo: Design Thinking (201..210) <-> Startups de Impacto (211..220)",
    startA: 201,
    endA: 210,
    startB: 211,
    endB: 220,
    invertedMarkerInA: /^Plano de Neg[óo]cios Express/i,
    invertedMarkerInB: /^Brainstorming de Ideias/i
  }
];
function extractDescobertaIdNumber(id) {
  const m = String(id || "").match(/DESC-0*(\d+)/i);
  return m ? parseInt(m[1], 10) : -1;
}
function extractDescobertaSubtheme(activityName) {
  const afterColon = activityName.includes(":") ? activityName.split(":").slice(1).join(":").trim() : activityName.trim();
  return afterColon.replace(/^(?:Mapeando|Jogando com|Transformando|Resolvendo)\s+/i, "").trim();
}
function replaceAllLiteral(text, search, replacement) {
  if (!search || search === replacement) return text;
  return text.split(search).join(replacement);
}
function splitDedicatedMoment(rawText, fallbackTitle) {
  const clean = sanitizePresentationText(String(rawText || "").trim());
  const match = clean.match(/^([^:—\-–(]+(?:\([^)]*min[^)]*\))?)[:—\-–]\s*(.+)$/s);
  return {
    title: match ? match[1].trim() : fallbackTitle,
    text: match ? match[2].trim() : clean
  };
}
function fixPortugueseContractions(text) {
  if (!text || typeof text !== "string") return "";
  return text.replace(/\bde O\b/g, "do").replace(/\bde A\b/g, "da").replace(/\bde Os\b/g, "dos").replace(/\bde As\b/g, "das").replace(/\bem O\b/g, "no").replace(/\bem A\b/g, "na").replace(/\bem Os\b/g, "nos").replace(/\bem As\b/g, "nas").replace(/\ba O\b/g, "ao").replace(/\ba Os\b/g, "aos").replace(/\ba A\b/g, "\xE0").replace(/\ba As\b/g, "\xE0s").replace(
    /\b(sobre|com|para|entre|contra|por|via|de|em|a) (O|A|Os|As|Um|Uma)\b/g,
    (_, prep, article) => `${prep} ${article.toLowerCase()}`
  );
}
function sanitizeDescobertaBank(rawItems) {
  const clones = (rawItems || []).map((item) => ({ ...item }));
  const byNum = /* @__PURE__ */ new Map();
  for (const item of clones) {
    const num = extractDescobertaIdNumber(item.ID || item.id);
    if (num > 0) byNum.set(num, item);
  }
  const repairedIds = /* @__PURE__ */ new Set();
  for (const pair of DESCOBERTA_SWAPPED_PAIRS) {
    const count = pair.endA - pair.startA + 1;
    for (let offset = 0; offset < count; offset++) {
      const itemA = byNum.get(pair.startA + offset);
      const itemB = byNum.get(pair.startB + offset);
      if (!itemA || !itemB) continue;
      const m2A = String(itemA["Momento 2 da Atividade"] || "").trim();
      const m2B = String(itemB["Momento 2 da Atividade"] || "").trim();
      if (pair.invertedMarkerInA.test(m2A) && pair.invertedMarkerInB.test(m2B)) {
        const subA = extractDescobertaSubtheme(String(itemA["Nome da Atividade"] || ""));
        const subB = extractDescobertaSubtheme(String(itemB["Nome da Atividade"] || ""));
        const restoredM2ForA = replaceAllLiteral(m2B, subB, subA);
        const restoredM2ForB = replaceAllLiteral(m2A, subA, subB);
        itemA["Momento 2 da Atividade"] = restoredM2ForA;
        itemB["Momento 2 da Atividade"] = restoredM2ForB;
        repairedIds.add(String(itemA.ID));
        repairedIds.add(String(itemB.ID));
      }
    }
  }
  const items = clones.map((item) => {
    const id = String(item.ID || item.id || "").trim();
    const nome = sanitizePresentationText(String(item["Nome da Atividade"] || item.Nome_da_Atividade || "").trim());
    const obj = fixPortugueseContractions(
      sanitizePresentationText(String(item["Objetivos da Atividade"] || item.Objetivos_da_Atividade || "").trim())
    );
    const resumo = fixPortugueseContractions(
      sanitizePresentationText(String(item.Resumo || item.resumo || "").trim())
    );
    const prep = fixPortugueseContractions(
      sanitizePresentationText(String(item["Prepara\xE7\xE3o"] || item.Preparacao || item.preparacao || "").trim())
    );
    const m1 = fixPortugueseContractions(
      sanitizePresentationText(String(item["Momento 1 da Atividade"] || item.momento_1_atividade || "").trim())
    );
    const m2 = fixPortugueseContractions(
      sanitizePresentationText(String(item["Momento 2 da Atividade"] || item.momento_2_atividade || "").trim())
    );
    const m3 = fixPortugueseContractions(
      sanitizePresentationText(String(item["Momento 3 da Atividade"] || item.momento_3_atividade || "").trim())
    );
    const materiais = fixPortugueseContractions(
      sanitizePresentationText(String(item.Materiais || "").trim())
    );
    const rawQty = String(item["Quantidade de alunos"] || item.Quantidade_de_alunos || "Pequenos grupos").trim();
    const groupNorm = normalizeStudentGroupSize(rawQty);
    const rawDur = Number(item["Dura\xE7\xE3o sugerida"] ?? item.Duracao_sugerida);
    const duration = !isNaN(rawDur) && rawDur > 0 ? rawDur : 50;
    const momentos = [];
    const execution_steps = [];
    if (m1) {
      const split1 = splitDedicatedMoment(m1, "Etapa 1 \u2014 Contextualiza\xE7\xE3o e Problematiza\xE7\xE3o");
      const norm1 = normalizeStepTitleToEtapa(split1.title, 1);
      momentos.push({ title: norm1.title, text: split1.text });
      execution_steps.push({
        stepNumber: 1,
        title: norm1.title,
        durationMinutes: norm1.durationMinutes,
        instruction: split1.text
      });
    }
    if (m2) {
      const split2 = splitDedicatedMoment(m2, "Etapa 2 \u2014 Investiga\xE7\xE3o Pr\xE1tica e Colaborativa");
      const norm2 = normalizeStepTitleToEtapa(split2.title, 2);
      momentos.push({ title: norm2.title, text: split2.text });
      execution_steps.push({
        stepNumber: 2,
        title: norm2.title,
        durationMinutes: norm2.durationMinutes,
        instruction: split2.text
      });
    }
    if (m3) {
      const split3 = splitDedicatedMoment(m3, "Etapa 3 \u2014 S\xEDntese e Compartilhamento");
      const norm3 = normalizeStepTitleToEtapa(split3.title, 3);
      momentos.push({ title: norm3.title, text: split3.text });
      execution_steps.push({
        stepNumber: 3,
        title: norm3.title,
        durationMinutes: norm3.durationMinutes,
        instruction: split3.text
      });
    }
    const rawLinks = String(item.Links || item.links || "").trim();
    const mediaResources = extractMediaResources(
      { text: rawLinks, labelHint: "Link da Atividade" },
      { text: obj },
      { text: resumo },
      { text: materiais }
    );
    return {
      ID: id,
      Trilha: "Descoberta",
      "Assunto Principal": String(item["Assunto Principal"] || item.assunto_principal || "Ci\xEAncia e Descoberta").trim(),
      "Nome da Atividade": nome,
      "Objetivos da Atividade": obj,
      Resumo: resumo,
      Prepara\u00E7\u00E3o: prep,
      "Momento 1 da Atividade": m1,
      "Momento 2 da Atividade": m2,
      "Momento 3 da Atividade": m3,
      "Dura\xE7\xE3o sugerida": duration,
      "Quantidade de alunos": rawQty,
      Materiais: materiais,
      Links: rawLinks,
      groupSize: groupNorm.primary,
      groupSizes: groupNorm.all,
      requiresPrintableSheet: detectRequiresPrintableSheet(nome, obj, resumo, prep, m1, m2, m3, materiais),
      momentos_detalhados: momentos,
      execution_steps,
      mediaResources,
      repairedMomento2: repairedIds.has(id)
    };
  });
  return {
    items,
    repairedCount: repairedIds.size
  };
}
function sanitizeTrackActivityBank(rawItems, trackHint) {
  const grouped = /* @__PURE__ */ new Map();
  let mergedDuplicatesCount = 0;
  for (const raw of rawItems || []) {
    const id = String(raw.ID || raw.id || "").trim();
    if (!id) continue;
    const rawCompCode = String(raw["Compet\xEAncia"] || raw.Competencia || "").trim().toUpperCase();
    const normCompCode = normalizeSkillCode(rawCompCode);
    const skilId = String(raw["Skil ID"] || raw.Skil_ID || "").trim();
    const existing = grouped.get(id);
    if (existing) {
      mergedDuplicatesCount++;
      existing.mergedRowCount++;
      if (normCompCode && !existing.competencies.includes(normCompCode)) {
        existing.competencies.push(normCompCode);
      }
      if (rawCompCode && !existing.rawCompetencies.includes(rawCompCode)) {
        existing.rawCompetencies.push(rawCompCode);
      }
      if (skilId && !existing.skillIds.includes(skilId)) {
        existing.skillIds.push(skilId);
      }
      continue;
    }
    const track = deduceTrackFromSkillCode(normCompCode || rawCompCode, raw.Trilha || trackHint);
    const nome = sanitizePresentationText(String(raw["Nome da Atividade"] || raw.Nome_da_Atividade || "").trim());
    const descComp = sanitizePresentationText(
      String(raw["Descri\xE7\xE3o da compet\xEAncia"] || raw.Descricao_da_competencia || "").trim()
    );
    const rawObjectives = String(raw["Objetivos da Atividade"] || raw.Objetivos_da_Atividade || "").trim();
    const sanitizedObjectives = sanitizePresentationText(rawObjectives);
    const materiais = sanitizePresentationText(String(raw.Materiais || "").trim());
    const rawQty = String(raw["Quantidade de alunos"] || raw.Quantidade_de_alunos || "").trim();
    const groupNorm = normalizeStudentGroupSize(rawQty);
    const parsedObjectives = parseStructuredActivityObjectives(sanitizedObjectives, {
      resumo: raw.Resumo || raw.resumo,
      preparacao: raw["Prepara\xE7\xE3o pr\xE9via"] || raw["Prepara\xE7\xE3o"] || raw.preparacao,
      objetivo: raw.Objetivo || raw.objetivo
    });
    const rawLinks = String(raw.Links || raw.links || "").trim();
    const mediaResources = extractMediaResources(
      { text: rawLinks, labelHint: "Link da Atividade" },
      { text: sanitizedObjectives },
      { text: materiais }
    );
    const requiresPrintableSheet = detectRequiresPrintableSheet(nome, sanitizedObjectives, materiais);
    grouped.set(id, {
      id,
      ID: id,
      competencies: normCompCode ? [normCompCode] : [],
      rawCompetencies: rawCompCode ? [rawCompCode] : [],
      skillIds: skilId ? [skilId] : [],
      "Skil ID": skilId || id,
      Compet\u00EAncia: normCompCode || rawCompCode,
      "Descri\xE7\xE3o da compet\xEAncia": descComp,
      "Nome da Atividade": nome,
      "Objetivos da Atividade": sanitizedObjectives,
      Materiais: materiais,
      "Dura\xE7\xE3o sugerida": raw["Dura\xE7\xE3o sugerida"] ?? raw.Duracao_sugerida ?? "",
      Links: rawLinks,
      "N\xEDvel": String(raw["N\xEDvel"] || raw.Nivel || "").trim(),
      "Quantidade de alunos": rawQty,
      groupSize: groupNorm.primary,
      groupSizes: groupNorm.all,
      requiresPrintableSheet,
      parsedObjectives,
      execution_steps: parsedObjectives.execution_steps,
      mediaResources,
      track,
      mergedRowCount: 1
    });
  }
  const items = Array.from(grouped.values());
  const printableCount = items.filter((i) => i.requiresPrintableSheet).length;
  return {
    items,
    rawRowCount: (rawItems || []).length,
    deduplicatedCount: items.length,
    mergedDuplicatesCount,
    printableCount
  };
}
function sanitizeAcolhimentoBank(rawItems) {
  return (rawItems || []).map((item, idx) => ({
    ID: String(item.ID || `ACOLHIMENTO-${String(idx + 1).padStart(3, "0")}`).trim(),
    "Nome da Atividade": sanitizePresentationText(String(item["Nome da Atividade"] || "").trim()),
    "RECEP\xC7\xC3O E CONEX\xC3O NA PORTA": sanitizePresentationText(
      String(item["RECEP\xC7\xC3O E CONEX\xC3O NA PORTA"] || "").trim()
    ),
    "Prepara\xE7\xE3o pr\xE9via": sanitizePresentationText(String(item["Prepara\xE7\xE3o pr\xE9via"] || "").trim()),
    "CHAMADA CRIATIVA": sanitizePresentationText(String(item["CHAMADA CRIATIVA"] || "").trim()),
    "ROTEIRO DA ATIVIDADE DE MINDFULNESS": sanitizePresentationText(
      String(item["ROTEIRO DA ATIVIDADE DE MINDFULNESS"] || "").trim()
    )
  }));
}

// src/types/index.ts
var LEVEL_ORDER = [
  "Desbravador",
  "Mochileiro",
  "Navegador",
  "Mergulhador",
  "Alpinista",
  "Aviador",
  "Astronauta"
];

// server/aiPrivacy.ts
var VALID_ZDP_LEVELS = new Set(LEVEL_ORDER);
function normalizeZdpLevel(raw) {
  const clean = String(raw || "").trim();
  if (!clean) return "Desbravador";
  const upper = clean.toUpperCase();
  if (upper === "G1") return "Mochileiro";
  if (upper === "G2") return "Navegador";
  if (upper === "GA") return "Alpinista";
  for (const lvl of LEVEL_ORDER) {
    if (lvl.toUpperCase() === upper) return lvl;
  }
  return "Desbravador";
}
function computeApproximateAgeRange(ages, zdpLevels) {
  const validAges = ages.filter((a) => Number.isFinite(a) && a >= 4 && a <= 18);
  if (validAges.length > 0) {
    const minAge = Math.min(...validAges);
    const maxAge = Math.max(...validAges);
    const low = Math.max(6, minAge - 1);
    const high = Math.min(16, Math.max(maxAge + 1, low + 2));
    return `${low} a ${high} anos`;
  }
  const primaryLevel = zdpLevels[0] || "Desbravador";
  switch (primaryLevel) {
    case "Desbravador":
      return "6 a 8 anos";
    case "Mochileiro":
      return "8 a 9 anos";
    case "Navegador":
      return "9 a 10 anos";
    case "Mergulhador":
      return "10 a 11 anos";
    case "Alpinista":
      return "11 a 12 anos";
    case "Aviador":
      return "12 a 13 anos";
    case "Astronauta":
      return "13 a 15 anos";
    default:
      return "7 a 10 anos";
  }
}
function scrubPiiFromText(text, namesToRedact = []) {
  if (!text || typeof text !== "string") return "";
  let scrubbed = text;
  scrubbed = scrubbed.replace(
    /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g,
    "[EMAIL_PROTEGIDO_LGPD]"
  );
  scrubbed = scrubbed.replace(
    /\b(?:ATV-\d{4}-\d{3,6}|EXT-\d{4}-\d{3,6}|\d{4}-\d{3,5})\b/gi,
    "[MATRICULA_PROTEGIDA_LGPD]"
  );
  scrubbed = scrubbed.replace(
    /\b(?:\d{4}-\d{2}-\d{2}|\d{2}\/\d{2}\/\d{4})\b/g,
    "[DATA_PROTEGIDA_LGPD]"
  );
  const sortedNames = Array.from(
    new Set(
      namesToRedact.map((n) => String(n || "").trim()).filter((n) => n.length >= 3)
    )
  ).sort((a, b) => b.length - a.length);
  for (const fullName of sortedNames) {
    const escaped = fullName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    scrubbed = scrubbed.replace(new RegExp(`\\b${escaped}\\b`, "gi"), "estudante");
  }
  return scrubbed.trim();
}
function anonymizeForAI(input) {
  const students = Array.isArray(input.students) ? input.students : [];
  const piiNamesToScrub = [...input.knownStudentNames || []];
  const extractedAges = [];
  const extractedLevels = /* @__PURE__ */ new Set();
  const levelDistribution = {};
  const extractedSkills = /* @__PURE__ */ new Set();
  const perStudentMasteredSets = [];
  const currentYear = (/* @__PURE__ */ new Date()).getFullYear();
  for (const std of students) {
    if (!std || typeof std !== "object") continue;
    if (typeof std.name === "string" && std.name.trim()) {
      piiNamesToScrub.push(std.name.trim());
    }
    if (std.current_level) {
      const normLvl = normalizeZdpLevel(std.current_level);
      extractedLevels.add(normLvl);
      levelDistribution[normLvl] = (levelDistribution[normLvl] || 0) + 1;
    }
    if (typeof std.age === "number" && Number.isFinite(std.age)) {
      extractedAges.push(std.age);
    } else if (typeof std.birth_date === "string") {
      const yearMatch = std.birth_date.match(/^(\d{4})/);
      if (yearMatch) {
        const approxAge = currentYear - parseInt(yearMatch[1], 10);
        if (approxAge >= 4 && approxAge <= 18) {
          extractedAges.push(approxAge);
        }
      }
    }
    const stdSet = /* @__PURE__ */ new Set();
    if (Array.isArray(std.mastered_skills)) {
      for (const sk of std.mastered_skills) {
        const norm = normalizeSkillCode(sk);
        if (norm) {
          extractedSkills.add(norm);
          stdSet.add(norm);
        }
      }
    }
    perStudentMasteredSets.push(stdSet);
  }
  const rawSkillInput = input.targetSkills ?? input.skillCodes ?? input.competencyCodes;
  const rawSkills = Array.isArray(rawSkillInput) ? rawSkillInput : typeof rawSkillInput === "string" ? rawSkillInput.split(",").map((s) => s.trim()) : [];
  const competencyCodes = [];
  for (const sk of rawSkills) {
    const norm = normalizeSkillCode(sk);
    if (norm && !competencyCodes.includes(norm)) {
      competencyCodes.push(norm);
    }
  }
  const zdpNextSet = new Set(competencyCodes);
  if (Array.isArray(input.trackOrderedSkills) && input.trackOrderedSkills.length > 0) {
    const orderedNorm = input.trackOrderedSkills.map((c) => normalizeSkillCode(c)).filter(Boolean);
    if (perStudentMasteredSets.length > 0) {
      for (const stdMastered of perStudentMasteredSets) {
        let highestMasteredIdx = -1;
        for (let idx = 0; idx < orderedNorm.length; idx++) {
          if (stdMastered.has(orderedNorm[idx])) {
            highestMasteredIdx = idx;
          }
        }
        const nextIdx = highestMasteredIdx + 1 < orderedNorm.length ? highestMasteredIdx + 1 : 0;
        let candidateNext = orderedNorm[nextIdx];
        if (stdMastered.has(candidateNext)) {
          const firstUnmastered = orderedNorm.find((code) => !stdMastered.has(code));
          if (firstUnmastered) candidateNext = firstUnmastered;
        }
        if (candidateNext) {
          zdpNextSet.add(candidateNext);
        }
      }
    } else if (zdpNextSet.size === 0 && orderedNorm[0]) {
      zdpNextSet.add(orderedNorm[0]);
    }
  }
  if (competencyCodes.length === 0 && zdpNextSet.size > 0) {
    competencyCodes.push(...Array.from(zdpNextSet).slice(0, 4));
  }
  if (competencyCodes.length === 0 && extractedSkills.size > 0) {
    competencyCodes.push(...Array.from(extractedSkills).slice(0, 3));
  }
  if (competencyCodes.length === 0) {
    competencyCodes.push("H1");
  }
  const zdpNextSkills = zdpNextSet.size > 0 ? Array.from(zdpNextSet) : [...competencyCodes];
  const masteredSkillsAggregated = Array.from(extractedSkills);
  const rawLevelInput = input.zdpLevels ?? input.fallbackLevels;
  const rawLevels = Array.isArray(rawLevelInput) ? rawLevelInput : typeof rawLevelInput === "string" ? rawLevelInput.split(",").map((s) => s.trim()) : [];
  for (const lvl of rawLevels) {
    if (lvl) {
      const normLvl = normalizeZdpLevel(lvl);
      if (VALID_ZDP_LEVELS.has(normLvl)) {
        extractedLevels.add(normLvl);
        if (students.length === 0) {
          levelDistribution[normLvl] = (levelDistribution[normLvl] || 0) + 1;
        }
      }
    }
  }
  const zdpLevels = extractedLevels.size > 0 ? Array.from(extractedLevels) : ["Mochileiro"];
  if (Object.keys(levelDistribution).length === 0) {
    for (const lvl of zdpLevels) {
      levelDistribution[lvl] = 1;
    }
  }
  const track = deduceTrackFromSkillCode(
    competencyCodes[0],
    typeof input.track === "string" ? input.track : void 0
  );
  const studentCount = typeof input.studentCount === "number" && input.studentCount > 0 ? input.studentCount : students.length > 0 ? students.length : 1;
  const approximateAgeRange = computeApproximateAgeRange(extractedAges, zdpLevels);
  const sanitizedPrompt = scrubPiiFromText(input.prompt ?? input.customPrompt, piiNamesToScrub);
  const distSummary = Object.entries(levelDistribution).map(([lvl, count]) => `${lvl}: ${count}`).join(", ");
  const pedagogicalPromptContext = [
    `Trilha: ${track}`,
    `Compet\xEAncias Alvo ZDP (N+1): ${zdpNextSkills.join(", ")}`,
    `Compet\xEAncias J\xE1 Dominadas pelo Grupo (Base Real): ${masteredSkillsAggregated.length > 0 ? masteredSkillsAggregated.slice(0, 12).join(", ") : "Em sondagem inicial"}`,
    `N\xEDveis ZDP: ${zdpLevels.join(", ")} (Distribui\xE7\xE3o: ${distSummary})`,
    `Faixa Et\xE1ria Aproximada: ${approximateAgeRange}`,
    `Quantidade de Alunos Selecionados: ${studentCount}`
  ].join(" | ");
  return {
    competencyCodes,
    zdpNextSkills,
    masteredSkillsAggregated,
    zdpLevels,
    levelDistribution,
    approximateAgeRange,
    ageRangeLabel: approximateAgeRange,
    track,
    studentCount,
    sanitizedPrompt,
    sanitizedCustomPrompt: sanitizedPrompt,
    pedagogicalPromptContext
  };
}

// server/pedagogyEngine.ts
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI, Type } from "@google/genai";
import { z } from "zod";
var __filename = fileURLToPath(import.meta.url);
var __dirname = path.dirname(__filename);
var PROJECT_ROOT = path.resolve(__dirname, "..");
var GEMINI_PEDAGOGY_MODEL = "gemini-2.5-flash";
function getGenAIClient() {
  return new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY || "",
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build"
      }
    }
  });
}
var ZdpRadarQuerySchema = z.object({
  track: z.enum([
    "Leitura",
    "Escrita",
    "Reda\xE7\xE3o",
    "Matem\xE1tica",
    "Ingl\xEAs",
    "Habilidades para a Vida"
  ]).optional().default("Leitura")
});
var NormalizedSkillSchema = z.string().trim().min(1, "C\xF3digo de compet\xEAncia obrigat\xF3rio.").transform((val) => normalizeSkillCode(val)).refine((val) => val.length > 0, {
  message: "C\xF3digo de compet\xEAncia inv\xE1lido ap\xF3s normaliza\xE7\xE3o."
});
var ZdpAdaptRequestSchema = z.object({
  activityId: z.string().trim().min(1, "O campo activityId \xE9 obrigat\xF3rio."),
  targetSkills: z.array(NormalizedSkillSchema).min(1, "Informe ao menos uma compet\xEAncia em targetSkills."),
  studentLevel: z.string().trim().min(1, "O campo studentLevel \xE9 obrigat\xF3rio.").transform((lvl) => normalizeLevelName(lvl)),
  groupSize: z.string().trim().min(1, "O campo groupSize \xE9 obrigat\xF3rio.").transform((gs) => normalizeStudentGroupSize(gs).primary),
  ageRange: z.string().trim().min(1, "O campo ageRange \xE9 obrigat\xF3rio.").max(60, "O campo ageRange deve ter no m\xE1ximo 60 caracteres."),
  customNotes: z.string().optional()
});
function normalizeTrackParameter(rawTrack) {
  const clean = String(rawTrack || "Leitura").trim();
  const lower = clean.toLowerCase();
  if (lower === "escrita" || lower === "reda\xE7\xE3o" || lower === "redacao") {
    return { requestedLabel: clean || "Escrita", canonicalTrack: "Reda\xE7\xE3o" };
  }
  if (lower === "matem\xE1tica" || lower === "matematica") {
    return { requestedLabel: "Matem\xE1tica", canonicalTrack: "Matem\xE1tica" };
  }
  if (lower === "ingl\xEAs" || lower === "ingles") {
    return { requestedLabel: "Ingl\xEAs", canonicalTrack: "Ingl\xEAs" };
  }
  if (lower.includes("habilidade") || lower.includes("vida")) {
    return {
      requestedLabel: "Habilidades para a Vida",
      canonicalTrack: "Habilidades para a Vida"
    };
  }
  return { requestedLabel: "Leitura", canonicalTrack: "Leitura" };
}
function normalizeLevelName(raw, fallbackCode) {
  const clean = String(raw || "").trim();
  const upper = clean.toUpperCase();
  if (upper === "G1") return "Mochileiro";
  if (upper === "G2") return "Navegador";
  if (upper === "GA") return "Alpinista";
  for (const lvl of LEVEL_ORDER) {
    if (lvl.toUpperCase() === upper) return lvl;
  }
  if (fallbackCode) {
    const matchNum = fallbackCode.match(/\d+/);
    if (matchNum) {
      const n = parseInt(matchNum[0], 10);
      if (n <= 10) return "Desbravador";
      if (n <= 25) return "Mochileiro";
      if (n <= 45) return "Navegador";
      if (n <= 70) return "Mergulhador";
      if (n <= 95) return "Alpinista";
      if (n <= 120) return "Aviador";
      return "Astronauta";
    }
  }
  return "Desbravador";
}
function extractSkillOrderKey(code) {
  const clean = String(code || "").trim().toUpperCase();
  const m = clean.match(/^([A-Z]+)(0*)(\d+)$/);
  if (!m) {
    return { prefix: clean, num: 9999, hasLeadingZero: false };
  }
  return {
    prefix: m[1],
    num: parseInt(m[3], 10),
    hasLeadingZero: m[2].length > 0
  };
}
function sortCanonicalCompetencies(list) {
  return [...list].sort((a, b) => {
    const ka = extractSkillOrderKey(a.code);
    const kb = extractSkillOrderKey(b.code);
    if (ka.prefix !== kb.prefix) {
      return ka.prefix.localeCompare(kb.prefix);
    }
    if (ka.num !== kb.num) {
      return ka.num - kb.num;
    }
    if (ka.hasLeadingZero !== kb.hasLeadingZero) {
      return ka.hasLeadingZero ? 1 : -1;
    }
    return a.code.localeCompare(b.code);
  });
}
function buildClassZdpRadar(params) {
  const { requestedLabel, canonicalTrack } = normalizeTrackParameter(params.requestedTrack);
  const rawTrackCompetencies = params.competencyCatalog.filter(
    (c) => c.track === canonicalTrack
  );
  const sortedCompetencies = sortCanonicalCompetencies(rawTrackCompetencies);
  const competencies = sortedCompetencies.map((c, idx) => ({
    code: c.code,
    normalizedCode: c.normalizedCode,
    name: c.name,
    description: c.description,
    track: c.track,
    level: normalizeLevelName(c.level, c.code),
    orderIndex: idx + 1,
    hasSemanticCollision: c.hasSemanticCollision
  }));
  const ZDP_NEXT_WINDOW = 3;
  const studentRows = [];
  const zdpFrequency = /* @__PURE__ */ new Map();
  let totalMasteredCells = 0;
  const sortedStudents = [...params.students].sort(
    (a, b) => a.name.localeCompare(b.name, "pt-BR")
  );
  for (const student of sortedStudents) {
    const masteredSet = /* @__PURE__ */ new Set();
    for (const rawSkill of student.mastered_skills || []) {
      const norm = normalizeSkillCode(rawSkill);
      if (norm) masteredSet.add(norm);
    }
    const cells = {};
    const orderedCells = [];
    const zdpNextSkills = [];
    let masteredCount = 0;
    let highestMasteredIdx = -1;
    for (let i = 0; i < competencies.length; i++) {
      const comp = competencies[i];
      if (masteredSet.has(comp.code) || masteredSet.has(comp.normalizedCode)) {
        highestMasteredIdx = i;
      }
    }
    const studentLvl = normalizeLevelName(student.current_level);
    const firstLevelIdx = competencies.findIndex((c) => c.level === studentLvl);
    const zdpStartIndex = highestMasteredIdx >= 0 ? Math.max(0, highestMasteredIdx - 1) : firstLevelIdx >= 0 ? firstLevelIdx : 0;
    for (let i = 0; i < competencies.length; i++) {
      const comp = competencies[i];
      const isMastered = masteredSet.has(comp.code) || masteredSet.has(comp.normalizedCode);
      if (isMastered) {
        cells[comp.code] = "MASTERED";
        masteredCount++;
        totalMasteredCells++;
      } else if (i >= zdpStartIndex && zdpNextSkills.length < ZDP_NEXT_WINDOW) {
        cells[comp.code] = "ZDP_NEXT";
        zdpNextSkills.push(comp.code);
        zdpFrequency.set(comp.code, (zdpFrequency.get(comp.code) || 0) + 1);
      } else {
        cells[comp.code] = "PENDING";
      }
    }
    if (zdpNextSkills.length === 0 && masteredCount < competencies.length) {
      for (const comp of competencies) {
        if (cells[comp.code] === "PENDING" && zdpNextSkills.length < ZDP_NEXT_WINDOW) {
          cells[comp.code] = "ZDP_NEXT";
          zdpNextSkills.push(comp.code);
          zdpFrequency.set(comp.code, (zdpFrequency.get(comp.code) || 0) + 1);
        }
      }
    }
    for (const comp of competencies) {
      orderedCells.push({
        competencyCode: comp.code,
        status: cells[comp.code]
      });
    }
    studentRows.push({
      studentId: student.id,
      studentName: student.name,
      avatar: student.avatar,
      currentLevel: studentLvl,
      masteredCount,
      zdpNextSkills,
      cells,
      orderedCells
    });
  }
  const suggestedGroups = generateProductiveGroupsDeterministic({
    studentRows,
    competencies,
    canonicalTrack,
    trackActivities: params.trackActivities
  });
  const totalPossibleCells = studentRows.length * Math.max(1, competencies.length);
  const averageMasteryPercent = studentRows.length > 0 && competencies.length > 0 ? Math.round(totalMasteredCells / totalPossibleCells * 100) : 0;
  const priorityZdpSkills = Array.from(zdpFrequency.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 5).map(([code]) => code);
  return {
    classId: params.classroom.id,
    className: params.classroom.name,
    requestedTrack: requestedLabel,
    canonicalTrack,
    generatedAt: (/* @__PURE__ */ new Date()).toISOString(),
    competencies,
    students: studentRows,
    summary: {
      totalStudents: studentRows.length,
      totalCompetencies: competencies.length,
      averageMasteryPercent,
      priorityZdpSkills
    },
    suggestedGroups
  };
}
function generateProductiveGroupsDeterministic(params) {
  const { studentRows, competencies, canonicalTrack, trackActivities } = params;
  if (studentRows.length === 0) return [];
  const compOrderMap = /* @__PURE__ */ new Map();
  for (const c of competencies) {
    compOrderMap.set(c.code, c.orderIndex);
  }
  const rankedStudents = [...studentRows].sort((a, b) => {
    const firstZdpA = a.zdpNextSkills[0] ? compOrderMap.get(a.zdpNextSkills[0]) ?? 999 : 999;
    const firstZdpB = b.zdpNextSkills[0] ? compOrderMap.get(b.zdpNextSkills[0]) ?? 999 : 999;
    if (firstZdpA !== firstZdpB) return firstZdpA - firstZdpB;
    const lvlA = LEVEL_ORDER.indexOf(a.currentLevel);
    const lvlB = LEVEL_ORDER.indexOf(b.currentLevel);
    if (lvlA !== lvlB) return lvlA - lvlB;
    if (a.masteredCount !== b.masteredCount) return a.masteredCount - b.masteredCount;
    return a.studentId.localeCompare(b.studentId);
  });
  const buckets = [];
  let idx = 0;
  const n = rankedStudents.length;
  while (idx < n) {
    const remaining = n - idx;
    if (remaining === 3) {
      buckets.push(rankedStudents.slice(idx, idx + 3));
      idx += 3;
    } else if (remaining === 4) {
      buckets.push(rankedStudents.slice(idx, idx + 2));
      buckets.push(rankedStudents.slice(idx + 2, idx + 4));
      idx += 4;
    } else if (remaining >= 2) {
      buckets.push(rankedStudents.slice(idx, idx + 2));
      idx += 2;
    } else {
      buckets.push(rankedStudents.slice(idx, idx + 1));
      idx += 1;
    }
  }
  const groupArchetypes = [
    "Agrupamento ZDP Alfa",
    "Agrupamento ZDP Beta",
    "Agrupamento ZDP Gama",
    "Agrupamento ZDP Delta",
    "Agrupamento ZDP \xC9psilon",
    "Agrupamento ZDP Zeta",
    "Agrupamento ZDP Eta",
    "Agrupamento ZDP Teta"
  ];
  return buckets.map((members, gIdx) => {
    const isTrio = members.length >= 3;
    const groupType = isTrio ? "TRIO" : "DUPLA";
    const skillCounts = /* @__PURE__ */ new Map();
    for (const m of members) {
      for (const sk of m.zdpNextSkills) {
        skillCounts.set(sk, (skillCounts.get(sk) || 0) + 1);
      }
    }
    const sortedTargetSkills = Array.from(skillCounts.entries()).sort((a, b) => {
      if (b[1] !== a[1]) return b[1] - a[1];
      return (compOrderMap.get(a[0]) ?? 999) - (compOrderMap.get(b[0]) ?? 999);
    }).slice(0, 3).map(([sk]) => sk);
    const targetSkills = sortedTargetSkills.length > 0 ? sortedTargetSkills : competencies[0] ? [competencies[0].code] : ["L1"];
    const memberLevelIndices = members.map((m) => Math.max(0, LEVEL_ORDER.indexOf(m.currentLevel))).sort((a, b) => a - b);
    const medianUpperIdx = memberLevelIndices[Math.floor(memberLevelIndices.length / 2)] ?? 0;
    const recommendedLevel = LEVEL_ORDER[medianUpperIdx] || "Desbravador";
    const peerMediationSkills = targetSkills.filter(
      (sk) => members.some((m) => m.cells[sk] === "MASTERED") && members.some((m) => m.cells[sk] !== "MASTERED")
    );
    const baseTitle = groupArchetypes[gIdx] || `Agrupamento ZDP ${gIdx + 1}`;
    const groupName = `${baseTitle} (${isTrio ? "Trio Produtivo" : "Dupla Produtiva"} \u2014 ${targetSkills.join(", ")})`;
    const pedagogicalRationale = peerMediationSkills.length > 0 ? `Agrupamento heterog\xEAneo na ZDP: h\xE1 complementaridade direta em ${peerMediationSkills.join(", ")}, permitindo que o par com dom\xEDnio consolidado atue como mediador proximal dos colegas.` : `Agrupamento por proximidade de ZDP: integrantes compartilham o desafio imediato em ${targetSkills.join(", ")} no n\xEDvel ${recommendedLevel}, favorecendo investiga\xE7\xE3o colaborativa entre pares.`;
    const topActivities = rankTopActivitiesForGroup({
      trackActivities,
      targetSkills,
      recommendedLevel,
      groupSize: isTrio ? "PEQUENOS_GRUPOS" /* PEQUENOS_GRUPOS */ : "DUPLA" /* DUPLA */,
      canonicalTrack,
      limit: 3
    });
    return {
      groupId: `zdp-group-${gIdx + 1}`,
      groupName,
      groupType,
      studentIds: members.map((m) => m.studentId),
      studentNames: members.map((m) => m.studentName),
      studentLevels: Array.from(new Set(members.map((m) => m.currentLevel))),
      targetSkills,
      recommendedLevel,
      pedagogicalRationale,
      topActivities
    };
  });
}
function rankTopActivitiesForGroup(params) {
  const { trackActivities, targetSkills, recommendedLevel, groupSize, canonicalTrack, limit = 3 } = params;
  const exactSkillSet = new Set(targetSkills.map((s) => normalizeSkillCode(s)));
  const reconciledSkillSet = new Set(
    targetSkills.flatMap((s) => getReconciledSkillCodes(s))
  );
  const recLevelIdx = Math.max(0, LEVEL_ORDER.indexOf(recommendedLevel));
  const scored = [];
  for (const rawItem of trackActivities) {
    const item = rawItem;
    const id = String(item.ID || item.id || "").trim();
    if (!id) continue;
    const rawCode = String(item["Compet\xEAncia"] || item.Competencia || "").trim();
    const normPrimary = normalizeSkillCode(rawCode);
    const itemCompetencies = Array.isArray(item.competencies) && item.competencies.length > 0 ? item.competencies.map((c) => normalizeSkillCode(c)) : normPrimary ? [normPrimary] : [];
    let exactMatches = 0;
    let reconciledMatches = 0;
    for (const c of itemCompetencies) {
      if (exactSkillSet.has(c)) exactMatches++;
      else if (reconciledSkillSet.has(c)) reconciledMatches++;
    }
    if (exactMatches === 0 && reconciledMatches === 0) {
      continue;
    }
    let score = exactMatches * 100 + reconciledMatches * 60;
    const itemLevel = normalizeLevelName(
      item["N\xEDvel"] || item.Nivel || item.required_level,
      normPrimary
    );
    const itemLevelIdx = Math.max(0, LEVEL_ORDER.indexOf(itemLevel));
    const levelDiff = Math.abs(itemLevelIdx - recLevelIdx);
    if (levelDiff === 0) score += 30;
    else if (levelDiff === 1) score += 18;
    else if (levelDiff === 2) score += 6;
    const itemGroupNorm = item.groupSize ? { primary: item.groupSize, all: item.groupSizes || [item.groupSize] } : normalizeStudentGroupSize(item["Quantidade de alunos"] || item.Quantidade_de_alunos);
    if (itemGroupNorm.all.includes(groupSize)) {
      score += 20;
    } else if (itemGroupNorm.all.includes("DUPLA" /* DUPLA */) || itemGroupNorm.all.includes("PEQUENOS_GRUPOS" /* PEQUENOS_GRUPOS */)) {
      score += 12;
    }
    const title = sanitizePresentationText(
      String(item["Nome da Atividade"] || item.Nome_da_Atividade || item.title || item.name || id).trim()
    );
    const rawObjectives = String(
      item["Objetivos da Atividade"] || item.Objetivos_da_Atividade || item.objective || ""
    ).trim();
    const parsedObj = item.parsedObjectives || parseStructuredActivityObjectives(rawObjectives);
    const materials = sanitizePresentationText(
      String(item.Materiais || "Fichas did\xE1ticas ATIVA e materiais manipul\xE1veis").trim()
    );
    const rawDur = Number(item["Dura\xE7\xE3o sugerida"] ?? item.Duracao_sugerida);
    const durationMinutes = !isNaN(rawDur) && rawDur > 0 ? rawDur : 35;
    const requiresPrintable = typeof item.requiresPrintableSheet === "boolean" ? item.requiresPrintableSheet : detectRequiresPrintableSheet(title, rawObjectives, materials);
    scored.push({
      id,
      title,
      competencies: itemCompetencies,
      primaryCompetency: itemCompetencies[0] || normPrimary || targetSkills[0],
      track: item.track || canonicalTrack,
      recommendedLevel: itemLevel,
      groupSize: itemGroupNorm.primary,
      durationMinutes,
      requiresPrintableSheet: requiresPrintable,
      objective: parsedObj.objective || parsedObj.summary || rawObjectives.slice(0, 220),
      materials,
      matchScore: score
    });
  }
  scored.sort((a, b) => {
    if (b.matchScore !== a.matchScore) return b.matchScore - a.matchScore;
    return a.id.localeCompare(b.id);
  });
  return scored.slice(0, limit);
}
async function generateZdpAdaptationForMoment3(params) {
  const { input, activityRecord, knownStudentNames = [] } = params;
  const rawTitle = String(
    activityRecord?.["Nome da Atividade"] || activityRecord?.Nome_da_Atividade || activityRecord?.title || activityRecord?.name || `Atividade ${input.activityId}`
  ).trim();
  const rawObjective = String(
    activityRecord?.["Objetivos da Atividade"] || activityRecord?.Objetivos_da_Atividade || activityRecord?.description || ""
  ).trim();
  const rawMaterials = String(
    activityRecord?.Materiais || "Materiais manipul\xE1veis e fichas did\xE1ticas ATIVA"
  ).trim();
  const anonymized = anonymizeForAI({
    competencyCodes: input.targetSkills,
    zdpLevels: [input.studentLevel],
    studentCount: input.groupSize === "INDIVIDUAL" /* INDIVIDUAL */ ? 1 : input.groupSize === "DUPLA" /* DUPLA */ ? 2 : input.groupSize === "PEQUENOS_GRUPOS" /* PEQUENOS_GRUPOS */ ? 3 : 20,
    prompt: `${rawTitle}. ${rawObjective}. ${input.customNotes || ""}`,
    knownStudentNames
  });
  const safeAgeRange = scrubPiiFromText(input.ageRange, knownStudentNames) || anonymized.approximateAgeRange;
  const safeActivityName = scrubPiiFromText(sanitizePresentationText(rawTitle), knownStudentNames);
  const safeActivityContext = scrubPiiFromText(
    sanitizePresentationText(rawObjective).slice(0, 1200),
    knownStudentNames
  );
  const safeMaterials = scrubPiiFromText(sanitizePresentationText(rawMaterials), knownStudentNames);
  const parsedObj = activityRecord?.parsedObjectives || parseStructuredActivityObjectives(rawObjective);
  const fallbackScaffolding = parsedObj?.variations?.G1 || `Media\xE7\xE3o Concreta (Scaffolding \u2014 N\xEDvel ${input.studentLevel}, ${safeAgeRange}): Inicie com modelagem passo a passo utilizando ${safeMaterials.toLowerCase()}. Divida a tarefa das compet\xEAncias ${anonymized.competencyCodes.join(", ")} em microetapas visuais, forne\xE7a cart\xF5es de pistas ou perguntas orientadoras e designe na ${input.groupSize === "DUPLA" /* DUPLA */ ? "dupla" : "equipe"} um par mediador para verbalizar o racioc\xEDnio antes do registro final.`;
  const fallbackChallenge = parsedObj?.variations?.GA || parsedObj?.variations?.G2 || `Expans\xE3o Cognitiva (Desafio ZDP \u2014 N\xEDvel ${input.studentLevel}, ${safeAgeRange}): Para os estudantes ou agrupamentos que conclu\xEDrem a etapa central com autonomia, proponha a cria\xE7\xE3o de um novo problema-desafio ou varia\xE7\xE3o autoral aplicando ${anonymized.competencyCodes.join(", ")} em um contexto in\xE9dito, explicando para outra ${input.groupSize === "DUPLA" /* DUPLA */ ? "dupla" : "equipe"} a estrat\xE9gia utilizada.`;
  let scaffolding = fallbackScaffolding;
  let challenge = fallbackChallenge;
  let generatedByAI = false;
  if (process.env.GEMINI_API_KEY) {
    try {
      const ai2 = getGenAIClient();
      const prompt = `Voc\xEA \xE9 um Especialista em Educa\xE7\xE3o e Zona de Desenvolvimento Proximal (ZDP de Lev Vygotsky) da plataforma ATIVA.
Elabore adapta\xE7\xF5es pedag\xF3gicas pr\xE1ticas para o Momento 3 (Laborat\xF3rio Pr\xE1tico) em sala de aula, estritamente anonimizadas (LGPD Art. 14).

CONTEXTO PEDAG\xD3GICO ANONIMIZADO:
- Contexto ZDP: ${anonymized.pedagogicalPromptContext}
- Faixa Et\xE1ria Informada: ${safeAgeRange}
- Formato do Agrupamento: ${input.groupSize}
- ID da Atividade: ${input.activityId}
- T\xEDtulo da Atividade: ${safeActivityName}
- Materiais Previstos: ${safeMaterials}
- Roteiro / Objetivos da Atividade: ${safeActivityContext || "Atividade pr\xE1tica focada nas compet\xEAncias alvo."}

Retorne um JSON contendo:
1. "scaffolding": Apoio concreto e andaime pedag\xF3gico passo a passo para estudantes que precisam de media\xE7\xE3o extra do professor ou do colega par (linguagem clara, acolhedora e imediatamente aplic\xE1vel em sala).
2. "challenge": Desafio de expans\xE3o cognitiva e metacognitiva para estudantes/grupos que concluem mais r\xE1pido (aprofundamento autoral conectado \xE0 mesma atividade).`;
      const response = await ai2.models.generateContent({
        model: GEMINI_PEDAGOGY_MODEL,
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              scaffolding: {
                type: Type.STRING,
                description: "Apoio concreto (andaime ZDP) em portugu\xEAs claro e aplic\xE1vel em sala para estudantes que precisam de media\xE7\xE3o extra."
              },
              challenge: {
                type: Type.STRING,
                description: "Desafio de expans\xE3o em portugu\xEAs claro para estudantes que concluem mais r\xE1pido."
              }
            },
            required: ["scaffolding", "challenge"]
          }
        }
      });
      const rawJson = (response.text ?? "").trim();
      if (rawJson) {
        const parsed = JSON.parse(rawJson);
        if (typeof parsed.scaffolding === "string" && parsed.scaffolding.trim().length > 15) {
          scaffolding = scrubPiiFromText(parsed.scaffolding.trim(), knownStudentNames);
        }
        if (typeof parsed.challenge === "string" && parsed.challenge.trim().length > 15) {
          challenge = scrubPiiFromText(parsed.challenge.trim(), knownStudentNames);
        }
        generatedByAI = true;
      }
    } catch (err) {
      console.warn("[ZDP-Adapt] Fallback estruturado acionado ap\xF3s erro na chamada Gemini:", err);
    }
  }
  return {
    activityId: input.activityId,
    activityName: safeActivityName,
    track: anonymized.track,
    targetSkills: anonymized.competencyCodes,
    studentLevel: input.studentLevel,
    groupSize: input.groupSize,
    ageRange: safeAgeRange,
    scaffolding,
    challenge,
    generatedByAI,
    generatedAt: (/* @__PURE__ */ new Date()).toISOString()
  };
}
var PRINTABLE_CACHE_DIR = path.join(PROJECT_ROOT, ".cache");
var PRINTABLE_CACHE_FILE = path.join(PRINTABLE_CACHE_DIR, "printable-sheets.json");
var memoryPrintableCache = /* @__PURE__ */ new Map();
var isDiskCacheLoaded = false;
function loadPrintableCacheFromDisk() {
  if (isDiskCacheLoaded) return;
  isDiskCacheLoaded = true;
  try {
    if (fs.existsSync(PRINTABLE_CACHE_FILE)) {
      const raw = fs.readFileSync(PRINTABLE_CACHE_FILE, "utf-8");
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        for (const [actId, doc] of Object.entries(parsed)) {
          if (doc && typeof doc === "object") {
            memoryPrintableCache.set(actId, doc);
          }
        }
      }
    }
  } catch (err) {
    console.warn("[PrintableCache] Falha ao ler .cache/printable-sheets.json, usando fallback em mem\xF3ria:", err);
  }
}
function savePrintableCacheToDisk() {
  let tmpPath = null;
  try {
    if (!fs.existsSync(PRINTABLE_CACHE_DIR)) {
      fs.mkdirSync(PRINTABLE_CACHE_DIR, { recursive: true });
    }
    const serialized = {};
    for (const [k, v] of memoryPrintableCache.entries()) {
      serialized[k] = v;
    }
    tmpPath = path.join(PRINTABLE_CACHE_DIR, `.printable-sheets.${process.pid}.${Date.now()}.tmp`);
    fs.writeFileSync(tmpPath, JSON.stringify(serialized, null, 2), "utf-8");
    fs.renameSync(tmpPath, PRINTABLE_CACHE_FILE);
    tmpPath = null;
  } catch (err) {
    console.warn("[PrintableCache] N\xE3o foi poss\xEDvel persistir em disco, mantendo em mem\xF3ria:", err);
    if (tmpPath && fs.existsSync(tmpPath)) {
      try {
        fs.unlinkSync(tmpPath);
      } catch {
      }
    }
  }
}
function getCachedPrintableSheet(activityId) {
  loadPrintableCacheFromDisk();
  const cleanId = String(activityId || "").trim();
  const hit = memoryPrintableCache.get(cleanId);
  if (!hit) return null;
  return {
    ...hit,
    cached: true
  };
}
function setCachedPrintableSheet(activityId, doc) {
  loadPrintableCacheFromDisk();
  const cleanId = String(activityId || "").trim();
  memoryPrintableCache.set(cleanId, { ...doc, cached: false });
  savePrintableCacheToDisk();
}
function buildFallbackPrintableSheet(params) {
  const {
    activityId,
    title,
    track,
    competencies,
    recommendedLevel,
    estimatedMinutes,
    requiresPrintableSheet,
    objectiveText,
    materialsText
  } = params;
  const isWordSearch = /ca[çc]a[\s-]?palavras?/i.test(`${title} ${objectiveText} ${materialsText}`);
  const hasCutout = /cartelas?|cart[õo]es|recort|fichas?|bingo|domin[óo]|baralho/i.test(
    `${title} ${objectiveText} ${materialsText}`
  );
  const sections = [
    {
      type: "reading_text",
      heading: "1. Contextualiza\xE7\xE3o e Ponto de Partida",
      instructions: "Leia atentamente o texto-base e observe os elementos destacados com sua dupla ou grupo.",
      content: objectiveText.length > 40 ? objectiveText : `Nesta miss\xE3o da trilha de ${track}, vamos investigar na pr\xE1tica as compet\xEAncias ${competencies.join(", ")}. Observe as pistas, converse com seus colegas e registre suas descobertas nos espa\xE7os abaixo.`,
      items: [
        `Foco da Investiga\xE7\xE3o: Compet\xEAncias ${competencies.join(", ")} (${track})`,
        `Materiais de Apoio: ${materialsText}`
      ]
    }
  ];
  if (hasCutout) {
    sections.push({
      type: "cutout_cards",
      heading: "2. Cartelas e Cart\xF5es Recort\xE1veis de Media\xE7\xE3o",
      instructions: "Recorte nas linhas tracejadas e organize os cart\xF5es sobre a mesa conforme a din\xE2mica orientada pelo(a) professor(a).",
      items: [
        `[CART\xC3O 1 - PISTA INICIAL] Conceito-chave de ${competencies[0] || track}: identifique um exemplo pr\xE1tico.`,
        `[CART\xC3O 2 - DESAFIO EM PAR] Explique para sua dupla como resolver ou classificar este caso.`,
        `[CART\xC3O 3 - CONEX\xC3O] Compare dois elementos da atividade e aponte semelhan\xE7as e diferen\xE7as.`,
        `[CART\xC3O 4 - VERIFICA\xC7\xC3O] Confira com o grupo se todos chegaram \xE0 mesma conclus\xE3o fundamentada.`,
        `[CART\xC3O 5 - EXPANS\xC3O ZDP] Crie um novo exemplo autoral seguindo a mesma regra.`,
        `[CART\xC3O 6 - S\xCDNTESE] Resuma a descoberta principal da equipe em uma frase clara.`
      ]
    });
  }
  if (isWordSearch) {
    sections.push({
      type: "word_search",
      heading: hasCutout ? "3. Ca\xE7a-Palavras Tem\xE1tico" : "2. Ca\xE7a-Palavras Tem\xE1tico",
      instructions: "Encontre no quadro abaixo os conceitos-chave trabalhados na atividade (horizontal e vertical).",
      items: ["LEITURA", "SABER", "TEXTO", "IDEIA", "GRUPO", "ATIVA"],
      grid: [
        ["L", "E", "I", "T", "U", "R", "A", "P"],
        ["M", "S", "A", "B", "E", "R", "T", "E"],
        ["T", "E", "X", "T", "O", "L", "I", "S"],
        ["C", "I", "D", "E", "I", "A", "V", "Q"],
        ["G", "R", "U", "P", "O", "N", "A", "U"]
      ]
    });
  }
  sections.push({
    type: "questions",
    heading: `${sections.length + 1}. Quest\xF5es de Investiga\xE7\xE3o e Aplica\xE7\xE3o`,
    instructions: "Discuta com seu grupo e responda com clareza:",
    items: [
      `1) A partir do que foi observado na atividade "${title}", qual \xE9 a ideia ou regra principal ligada a ${competencies.join(", ")}?`,
      `2) Escolha um dos cart\xF5es ou situa\xE7\xF5es apresentadas e justifique como voc\xEA e sua dupla chegaram \xE0 resposta.`,
      `3) Desafio ZDP: Elabore uma situa\xE7\xE3o ou pergunta in\xE9dita sobre o tema para outra dupla responder.`
    ]
  });
  sections.push({
    type: "writing_lines",
    heading: `${sections.length + 1}. Registro Autoral para o Portf\xF3lio`,
    instructions: "Utilize as linhas abaixo para redigir sua conclus\xE3o final e autoavalia\xE7\xE3o da aula.",
    items: [
      "O que eu j\xE1 sabia antes da atividade e o que aprendi hoje com meu grupo:",
      "Minha principal evid\xEAncia de aprendizagem para o Portf\xF3lio:"
    ],
    lineCount: 6
  });
  return {
    activityId,
    title: `Folha de Atividade A4 \u2014 ${title}`,
    subtitle: `Trilha ${track} \u2022 Compet\xEAncias: ${competencies.join(", ")} \u2022 N\xEDvel ZDP: ${recommendedLevel}`,
    track,
    competencies,
    recommendedLevel,
    estimatedMinutes,
    requiresPrintableSheet,
    studentInstructions: "Preencha seu nome e turma no cabe\xE7alho da folha. Leia cada se\xE7\xE3o com aten\xE7\xE3o, realize as etapas pr\xE1ticas com sua dupla ou grupo e registre suas respostas completas.",
    sections,
    teacherAnswerKey: [
      {
        sectionHeading: "1. Contextualiza\xE7\xE3o e Cart\xF5es Recort\xE1veis",
        expectedAnswer: `O estudante deve mobilizar os conceitos da(s) compet\xEAncia(s) ${competencies.join(", ")}, relacionando corretamente os cart\xF5es/exemplos ao objetivo central da atividade.`,
        mediationTip: "Circule entre as duplas pedindo que o estudante com maior dom\xEDnio verbalize a pista sem entregar a resposta pronta ao colega."
      },
      {
        sectionHeading: "Quest\xF5es de Investiga\xE7\xE3o e Registro Autoral",
        expectedAnswer: "Respostas coerentes com o texto-base/experimento pr\xE1tico, apresentando justificativa pr\xF3pria e exemplo autoral v\xE1lido no Desafio ZDP.",
        mediationTip: "Utilize o registro final da se\xE7\xE3o de linhas para compor a evid\xEAncia formativa do estudante no Portf\xF3lio ATIVA."
      }
    ],
    cached: false,
    generatedByAI: false,
    generatedAt: (/* @__PURE__ */ new Date()).toISOString()
  };
}
async function generateOrGetPrintableSheetA4(params) {
  const cleanId = String(params.activityId || "").trim();
  if (!params.forceRegenerate) {
    const cachedDoc = getCachedPrintableSheet(cleanId);
    if (cachedDoc) {
      return cachedDoc;
    }
  }
  const record = params.activityRecord || {};
  const rawTitle = sanitizePresentationText(
    String(
      record["Nome da Atividade"] || record.Nome_da_Atividade || record.title || record.name || `Atividade ${cleanId}`
    ).trim()
  );
  const rawCode = String(record["Compet\xEAncia"] || record.Competencia || record.skill_code || "L1").trim();
  const normPrimary = normalizeSkillCode(rawCode) || "L1";
  const competencies = Array.isArray(record.competencies) && record.competencies.length > 0 ? record.competencies.map((c) => normalizeSkillCode(c)) : [normPrimary];
  const anonymized = anonymizeForAI({
    competencyCodes: competencies,
    track: record.track || record.Trilha,
    zdpLevels: [record["N\xEDvel"] || record.Nivel || record.required_level || "Mochileiro"],
    prompt: `${rawTitle}. ${record["Objetivos da Atividade"] || record.Objetivos_da_Atividade || ""}`,
    knownStudentNames: params.knownStudentNames || []
  });
  const track = anonymized.track;
  const recommendedLevel = anonymized.zdpLevels[0] || "Mochileiro";
  const rawDur = Number(record["Dura\xE7\xE3o sugerida"] ?? record.Duracao_sugerida);
  const estimatedMinutes = !isNaN(rawDur) && rawDur > 0 ? rawDur : 35;
  const rawObjective = sanitizePresentationText(
    String(
      record["Objetivos da Atividade"] || record.Objetivos_da_Atividade || record.description || record.Resumo || ""
    ).trim()
  );
  const rawMaterials = sanitizePresentationText(
    String(record.Materiais || "Folha impressa A4, l\xE1pis, borracha e tesoura sem ponta").trim()
  );
  const requiresPrintableSheet = typeof record.requiresPrintableSheet === "boolean" ? record.requiresPrintableSheet : detectRequiresPrintableSheet(rawTitle, rawObjective, rawMaterials);
  const fallbackDoc = buildFallbackPrintableSheet({
    activityId: cleanId,
    title: rawTitle,
    track,
    competencies: anonymized.competencyCodes,
    recommendedLevel,
    estimatedMinutes,
    requiresPrintableSheet,
    objectiveText: scrubPiiFromText(rawObjective, params.knownStudentNames),
    materialsText: scrubPiiFromText(rawMaterials, params.knownStudentNames)
  });
  if (!process.env.GEMINI_API_KEY) {
    setCachedPrintableSheet(cleanId, fallbackDoc);
    return fallbackDoc;
  }
  try {
    const ai2 = getGenAIClient();
    const safeObjective = scrubPiiFromText(rawObjective.slice(0, 1600), params.knownStudentNames);
    const safeMaterials = scrubPiiFromText(rawMaterials, params.knownStudentNames);
    const prompt = `Voc\xEA \xE9 um designer instrucional e especialista em materiais did\xE1ticos estruturados (BNCC e ZDP de Lev Vygotsky) da plataforma ATIVA.
Gere o conte\xFAdo COMPLETO de uma Folha de Atividade Imprim\xEDvel em formato A4 pronta para uso imediato pelo aluno em sala, acompanhada do Gabarito e Orienta\xE7\xF5es do Professor em p\xE1gina separada.

DADOS DA ATIVIDADE DO BANCO SANEADO:
- ID da Atividade: ${cleanId}
- Nome da Atividade: ${rawTitle}
- Trilha do Conhecimento: ${track}
- Compet\xEAncias Alvo: ${anonymized.competencyCodes.join(", ")}
- N\xEDvel ZDP: ${recommendedLevel} (${anonymized.ageRangeLabel})
- Tempo Estimado: ${estimatedMinutes} minutos
- Materiais Previstos: ${safeMaterials}
- Roteiro e Objetivos: ${safeObjective}

REGRAS OBRIGAT\xD3RIAS:
1. O material deve ser 100% completo e pronto para impress\xE3o A4 (NUNCA use placeholders como "[insira texto aqui]" ou "etc."). Escreva textos de leitura reais, perguntas completas, cart\xF5es recort\xE1veis reais ou ca\xE7a-palavras completos pertinentes \xE0 atividade.
2. Inclua entre 3 e 5 se\xE7\xF5es em "sections", usando os tipos adequados \xE0 atividade dentre:
   - "reading_text" (texto-base completo ou situa\xE7\xE3o-problema contextualizada)
   - "questions" (quest\xF5es estruturadas de compreens\xE3o, aplica\xE7\xE3o e reflex\xE3o ZDP)
   - "cutout_cards" (cartelas, fichas ou cart\xF5es recort\xE1veis completos quando a atividade envolver cart\xF5es/anexos/jogos)
   - "word_search" (lista de palavras-chave e grade de letras quando aplic\xE1vel)
   - "writing_lines" (proposta de produ\xE7\xE3o autoral/s\xEDntese com n\xFAmero de linhas para escrita)
3. Preencha "teacherAnswerKey" com respostas esperadas detalhadas e dicas de media\xE7\xE3o ZDP para o professor.`;
    const response = await ai2.models.generateContent({
      model: GEMINI_PEDAGOGY_MODEL,
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            subtitle: { type: Type.STRING },
            track: { type: Type.STRING },
            estimatedMinutes: { type: Type.INTEGER },
            studentInstructions: { type: Type.STRING },
            sections: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  type: {
                    type: Type.STRING,
                    description: "One of: reading_text, questions, cutout_cards, word_search, writing_lines"
                  },
                  heading: { type: Type.STRING },
                  instructions: { type: Type.STRING },
                  content: { type: Type.STRING },
                  items: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING }
                  },
                  lineCount: { type: Type.INTEGER }
                },
                required: ["type", "heading", "items"]
              }
            },
            teacherAnswerKey: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  sectionHeading: { type: Type.STRING },
                  expectedAnswer: { type: Type.STRING },
                  mediationTip: { type: Type.STRING }
                },
                required: ["sectionHeading", "expectedAnswer", "mediationTip"]
              }
            }
          },
          required: [
            "title",
            "subtitle",
            "track",
            "estimatedMinutes",
            "studentInstructions",
            "sections",
            "teacherAnswerKey"
          ]
        }
      }
    });
    const rawJson = (response.text ?? "").trim();
    if (rawJson) {
      const parsed = JSON.parse(rawJson);
      const validTypes = /* @__PURE__ */ new Set([
        "reading_text",
        "questions",
        "cutout_cards",
        "word_search",
        "writing_lines"
      ]);
      const normalizedSections = Array.isArray(parsed.sections) ? parsed.sections.filter((s) => s && typeof s.heading === "string").map((s) => {
        const secType = validTypes.has(s.type) ? s.type : "questions";
        return {
          type: secType,
          heading: String(s.heading).trim(),
          instructions: s.instructions ? String(s.instructions).trim() : void 0,
          content: s.content ? String(s.content).trim() : void 0,
          items: Array.isArray(s.items) ? s.items.map((it) => String(it).trim()).filter(Boolean) : [],
          lineCount: typeof s.lineCount === "number" && s.lineCount > 0 ? Math.min(20, s.lineCount) : secType === "writing_lines" ? 6 : void 0
        };
      }) : fallbackDoc.sections;
      const normalizedAnswerKey = Array.isArray(
        parsed.teacherAnswerKey
      ) ? parsed.teacherAnswerKey.filter((k) => k && k.expectedAnswer).map((k) => ({
        sectionHeading: String(k.sectionHeading || "Se\xE7\xE3o da Atividade").trim(),
        expectedAnswer: String(k.expectedAnswer).trim(),
        mediationTip: String(
          k.mediationTip || "Mediar por perguntas abertas na ZDP."
        ).trim()
      })) : fallbackDoc.teacherAnswerKey;
      const doc = {
        activityId: cleanId,
        title: String(parsed.title || fallbackDoc.title).trim(),
        subtitle: String(parsed.subtitle || fallbackDoc.subtitle).trim(),
        track,
        competencies: anonymized.competencyCodes,
        recommendedLevel,
        estimatedMinutes: typeof parsed.estimatedMinutes === "number" && parsed.estimatedMinutes > 0 ? parsed.estimatedMinutes : estimatedMinutes,
        requiresPrintableSheet,
        studentInstructions: String(
          parsed.studentInstructions || fallbackDoc.studentInstructions
        ).trim(),
        sections: normalizedSections.length > 0 ? normalizedSections : fallbackDoc.sections,
        teacherAnswerKey: normalizedAnswerKey.length > 0 ? normalizedAnswerKey : fallbackDoc.teacherAnswerKey,
        cached: false,
        generatedByAI: true,
        generatedAt: (/* @__PURE__ */ new Date()).toISOString()
      };
      setCachedPrintableSheet(cleanId, doc);
      return doc;
    }
  } catch (err) {
    console.warn("[PrintableSheet] Fallback acionado ap\xF3s falha na gera\xE7\xE3o Gemini:", err);
  }
  setCachedPrintableSheet(cleanId, fallbackDoc);
  return fallbackDoc;
}
function buildClassZdpRadarFromRepository(repository, params) {
  const classroom = repository.findClassById(params.classId);
  if (!classroom) return null;
  const classStudents = repository.getStudentsByClassId(classroom.id);
  const radar = buildClassZdpRadar({
    classroom,
    students: classStudents,
    requestedTrack: params.requestedTrack,
    competencyCatalog: params.competencyCatalog,
    trackActivities: params.trackActivities
  });
  if (params.actor) {
    repository.appendAuditLog({
      actor_user_id: params.actor.userId,
      actor_role: params.actor.role,
      actor_email: params.actor.email,
      school_id: classroom.school_id || params.actor.schoolId,
      action: "ZDP_RADAR_ACCESSED",
      resource_type: "class",
      resource_id: classroom.id,
      ip_address: params.actor.ipAddress,
      metadata: {
        track: radar.canonicalTrack,
        studentCount: radar.summary.totalStudents,
        groupCount: radar.suggestedGroups.length
      }
    });
  }
  return radar;
}
async function generateZdpAdaptationWithRepository(repository, params) {
  const knownStudentNames = repository.getStudents().map((s) => s.name);
  const adaptation = await generateZdpAdaptationForMoment3({
    input: params.input,
    activityRecord: params.activityRecord,
    knownStudentNames
  });
  if (params.actor) {
    repository.appendAuditLog({
      actor_user_id: params.actor.userId,
      actor_role: params.actor.role,
      actor_email: params.actor.email,
      school_id: params.actor.schoolId,
      action: "AI_ZDP_ADAPTATION_GENERATED",
      resource_type: "activity",
      resource_id: adaptation.activityId,
      ip_address: params.actor.ipAddress,
      metadata: {
        track: adaptation.track,
        targetSkills: adaptation.targetSkills,
        generatedByAI: adaptation.generatedByAI
      }
    });
  }
  return adaptation;
}
async function generatePrintableSheetWithRepository(repository, params) {
  const knownStudentNames = repository.getStudents().map((s) => s.name);
  const sheet = await generateOrGetPrintableSheetA4({
    activityId: params.activityId,
    forceRegenerate: params.forceRegenerate,
    activityRecord: params.activityRecord,
    knownStudentNames
  });
  if (params.actor) {
    repository.appendAuditLog({
      actor_user_id: params.actor.userId,
      actor_role: params.actor.role,
      actor_email: params.actor.email,
      school_id: params.actor.schoolId,
      action: params.forceRegenerate ? "PRINTABLE_SHEET_A4_REGENERATED" : "PRINTABLE_SHEET_A4_EXPORTED",
      resource_type: "activity",
      resource_id: sheet.activityId,
      ip_address: params.actor.ipAddress,
      metadata: {
        track: sheet.track,
        cached: sheet.cached,
        generatedByAI: sheet.generatedByAI
      }
    });
  }
  return sheet;
}

// server/repositories/JsonFileRepository.ts
import crypto2 from "crypto";
import fs2 from "fs";
import path2 from "path";
import { fileURLToPath as fileURLToPath2 } from "url";
var __filename2 = fileURLToPath2(import.meta.url);
var __dirname2 = path2.dirname(__filename2);
var DEFAULT_STORE_PATH = path2.resolve(__dirname2, "..", "..", "data", "db_store.json");
var MAX_AUDIT_LOGS = 2e3;
var isProductionEnv = () => process.env.NODE_ENV === "production";
var DEMO_SEED_PASSWORD_HASHES = {};
if (!isProductionEnv()) {
  for (const su of SEED_USERS) {
    const plainSeedPass = (su.temporaryPassword || "Ativa@123").trim();
    DEMO_SEED_PASSWORD_HASHES[su.id] = hashPasswordScrypt(plainSeedPass).encoded;
    DEMO_SEED_PASSWORD_HASHES[su.email.toLowerCase()] = DEMO_SEED_PASSWORD_HASHES[su.id];
  }
}
var COMMON_PREVIEW_DEMO_HASHES = isProductionEnv() ? [] : [
  hashPasswordScrypt("123").encoded,
  hashPasswordScrypt("Ativa@123").encoded
];
var JsonFileRepository = class {
  constructor(storePath = DEFAULT_STORE_PATH) {
    this.provider = "json";
    this.organizations = [...SEED_ORGANIZATIONS];
    this.users = [];
    this.classes = [...SEED_CLASSES];
    this.students = [...SEED_STUDENTS];
    this.assessments = [...SEED_ASSESSMENTS];
    this.results = [...SEED_RESULTS];
    this.lessonPlans = [...SEED_LESSON_PLANS];
    this.auditLogs = [];
    this.adaptiveSessions = {};
    this.attendance = [...SEED_ATTENDANCE];
    this.portfolio = [...SEED_PORTFOLIO];
    this.comments = [...SEED_COMMENTS];
    this.customActivities = [];
    this.storePath = path2.resolve(storePath);
    this.dataDir = path2.dirname(this.storePath);
    this.loadFromDisk();
  }
  ensureDataDir() {
    if (!fs2.existsSync(this.dataDir)) {
      fs2.mkdirSync(this.dataDir, { recursive: true });
    }
  }
  /**
   * Escrita atômica em disco: escreve em um arquivo temporário único no mesmo
   * diretório e executa `fs.renameSync` sobre o destino final.
   */
  persist() {
    let tempFilePath = null;
    try {
      this.ensureDataDir();
      const persistedUsers = this.users.map((u) => {
        const clone = { ...u };
        delete clone.temporaryPassword;
        delete clone.password;
        return clone;
      });
      const snapshot = {
        users: persistedUsers,
        students: this.students,
        organizations: this.organizations,
        classes: this.classes,
        assessments: this.assessments,
        results: this.results,
        lessonPlans: this.lessonPlans,
        auditLogs: this.auditLogs.slice(0, MAX_AUDIT_LOGS),
        adaptiveSessions: this.adaptiveSessions,
        attendance: this.attendance,
        portfolio: this.portfolio,
        comments: this.comments,
        customActivities: this.customActivities
      };
      const serialized = JSON.stringify(snapshot, null, 2);
      const uniqueSuffix = `${process.pid}.${Date.now()}.${crypto2.randomBytes(4).toString("hex")}`;
      tempFilePath = path2.join(this.dataDir, `.db_store.${uniqueSuffix}.tmp`);
      fs2.writeFileSync(tempFilePath, serialized, { encoding: "utf-8", mode: 384 });
      fs2.renameSync(tempFilePath, this.storePath);
      tempFilePath = null;
    } catch (err) {
      console.error("[JsonFileRepository] Erro na escrita at\xF4mica de db_store.json:", err);
      if (tempFilePath && fs2.existsSync(tempFilePath)) {
        try {
          fs2.unlinkSync(tempFilePath);
        } catch {
        }
      }
    }
  }
  loadFromDisk() {
    try {
      this.ensureDataDir();
      this.users = SEED_USERS.map((su) => this.migrateUserRecord(su));
      if (fs2.existsSync(this.storePath)) {
        const raw = fs2.readFileSync(this.storePath, "utf-8");
        const data = JSON.parse(raw);
        if (Array.isArray(data.organizations) && data.organizations.length > 0) {
          this.organizations = data.organizations;
        }
        if (Array.isArray(data.classes)) {
          const dedupedClasses = [];
          const seenClassIds = /* @__PURE__ */ new Set();
          for (const c of data.classes) {
            if (c?.id && !seenClassIds.has(c.id)) {
              seenClassIds.add(c.id);
              dedupedClasses.push(c);
            }
          }
          for (const sc of SEED_CLASSES) {
            if (!seenClassIds.has(sc.id)) {
              seenClassIds.add(sc.id);
              dedupedClasses.push(sc);
            }
          }
          this.classes = dedupedClasses;
        }
        if (Array.isArray(data.students)) {
          const dedupedStudents = [];
          const seenStdIds = /* @__PURE__ */ new Set();
          for (const s of data.students) {
            if (s?.id && !seenStdIds.has(s.id)) {
              seenStdIds.add(s.id);
              dedupedStudents.push(s);
            }
          }
          for (const ss of SEED_STUDENTS) {
            if (!seenStdIds.has(ss.id)) {
              seenStdIds.add(ss.id);
              dedupedStudents.push(ss);
            }
          }
          this.students = dedupedStudents;
        }
        if (Array.isArray(data.users)) {
          const dedupedUsers = [];
          const seenEmails = /* @__PURE__ */ new Set();
          const seenIds = /* @__PURE__ */ new Set();
          for (const u of data.users) {
            const emailKey = (u?.email || "").trim().toLowerCase();
            if (emailKey && !seenEmails.has(emailKey) && !seenIds.has(u.id)) {
              const migrated = this.migrateUserRecord(u);
              seenEmails.add(migrated.email.toLowerCase());
              seenIds.add(migrated.id);
              dedupedUsers.push(migrated);
            }
          }
          for (const su of SEED_USERS) {
            const suEmailKey = su.email.trim().toLowerCase();
            if (!seenEmails.has(suEmailKey) && !seenIds.has(su.id)) {
              const migratedSeed = this.migrateUserRecord(su);
              seenEmails.add(suEmailKey);
              seenIds.add(migratedSeed.id);
              dedupedUsers.push(migratedSeed);
            }
          }
          this.users = dedupedUsers;
        }
        if (Array.isArray(data.assessments)) {
          this.assessments = data.assessments.map((a) => ({
            ...a,
            skill_codes: (a.skill_codes || []).map((sk) => normalizeSkillCode(sk)).filter(Boolean)
          }));
        }
        if (Array.isArray(data.results)) {
          this.results = data.results.map((r) => ({
            ...r,
            mastered_skills: (r.mastered_skills || []).map((sk) => normalizeSkillCode(sk)).filter(Boolean)
          }));
        }
        if (Array.isArray(data.lessonPlans)) {
          const planMap = /* @__PURE__ */ new Map();
          for (const p of data.lessonPlans) {
            if (p?.id) {
              planMap.set(p.id, this.hydrateLessonPlan(p));
            }
          }
          for (const sp of SEED_LESSON_PLANS) {
            const existing = planMap.get(sp.id);
            if (existing) {
              planMap.set(
                sp.id,
                this.hydrateLessonPlan({
                  ...sp,
                  ...existing,
                  moments: sp.moments || existing.moments,
                  general_notes: sp.general_notes || existing.general_notes
                })
              );
            } else {
              planMap.set(sp.id, this.hydrateLessonPlan(sp));
            }
          }
          this.lessonPlans = Array.from(planMap.values());
        } else {
          this.lessonPlans = SEED_LESSON_PLANS.map((sp) => this.hydrateLessonPlan(sp));
        }
        if (Array.isArray(data.auditLogs)) {
          this.auditLogs = data.auditLogs.slice(0, MAX_AUDIT_LOGS);
        }
        if (Array.isArray(data.customActivities)) {
          this.customActivities = data.customActivities.map((act) => ({
            ...act,
            skill_code: normalizeSkillCode(act.skill_code) || act.skill_code,
            media_resources: Array.isArray(act.media_resources) ? act.media_resources : extractMediaResources(act.links, act.description, act.materials)
          }));
        }
        if (data.adaptiveSessions && typeof data.adaptiveSessions === "object") {
          this.adaptiveSessions = data.adaptiveSessions;
        }
        if (Array.isArray(data.attendance)) {
          this.attendance = data.attendance;
        }
        if (Array.isArray(data.portfolio)) {
          this.portfolio = data.portfolio;
        }
        if (Array.isArray(data.comments)) {
          this.comments = data.comments;
        }
        this.persist();
        return;
      }
    } catch (err) {
      console.error("[JsonFileRepository] Erro ao carregar db_store.json:", err);
    }
    this.lessonPlans = this.lessonPlans.map((sp) => this.hydrateLessonPlan(sp));
    this.persist();
  }
  // ===========================================================================
  // ORGANIZATIONS
  // ===========================================================================
  getOrganizations() {
    return this.organizations;
  }
  findOrganizationById(id) {
    return this.organizations.find((o) => o.id === id);
  }
  findOrganizationByName(name) {
    const clean = String(name || "").trim().toLowerCase();
    if (!clean) return void 0;
    return this.organizations.find((o) => o.name.trim().toLowerCase() === clean);
  }
  createOrganization(org) {
    this.organizations.push(org);
    this.persist();
    return org;
  }
  // ===========================================================================
  // USERS & CREDENTIAL MIGRATION
  // ===========================================================================
  resolveUserSchoolId(user) {
    if (user.school_id) return user.school_id;
    if (user.schoolName) {
      const matchedOrg = this.findOrganizationByName(user.schoolName);
      if (matchedOrg) return matchedOrg.id;
    }
    return this.organizations[0]?.id || "org-1";
  }
  migrateUserRecord(rawUser, existingRecord) {
    const emailLower = String(rawUser.email || existingRecord?.email || "").trim().toLowerCase();
    const isMasterAdmin = emailLower === "luiz@atiiva.com" || rawUser.id === "user-admin" || existingRecord?.id === "user-admin";
    const seedMatch = SEED_USERS.find(
      (su) => su.id === rawUser.id || su.email.toLowerCase() === emailLower
    );
    let passwordHash = isScryptEncoded(rawUser.passwordHash) ? rawUser.passwordHash : isScryptEncoded(existingRecord?.passwordHash) ? existingRecord.passwordHash : void 0;
    const incomingPlain = typeof rawUser.password === "string" && rawUser.password.trim() ? rawUser.password.trim() : typeof rawUser.temporaryPassword === "string" && rawUser.temporaryPassword.trim() ? rawUser.temporaryPassword.trim() : void 0;
    if (incomingPlain && !isScryptEncoded(incomingPlain)) {
      passwordHash = hashPasswordScrypt(incomingPlain).encoded;
    } else if (incomingPlain && isScryptEncoded(incomingPlain)) {
      passwordHash = incomingPlain;
    }
    if (!passwordHash) {
      if (isMasterAdmin) {
        const envAdminPass = process.env.ADMIN_INITIAL_PASSWORD?.trim();
        if (envAdminPass) {
          passwordHash = hashPasswordScrypt(envAdminPass).encoded;
        } else if (isProductionEnv()) {
          const ephemeralSecret = crypto2.randomBytes(24).toString("hex");
          console.warn(
            "[JsonFileRepository] AVISO DE SEGURAN\xC7A: ADMIN_INITIAL_PASSWORD n\xE3o definida em produ\xE7\xE3o. Gerado hash aleat\xF3rio de bloqueio para o Master Admin."
          );
          passwordHash = hashPasswordScrypt(ephemeralSecret).encoded;
        } else {
          passwordHash = hashPasswordScrypt("123").encoded;
        }
      } else if (seedMatch && !isProductionEnv()) {
        passwordHash = DEMO_SEED_PASSWORD_HASHES[seedMatch.id] || hashPasswordScrypt(seedMatch.temporaryPassword || "Ativa@123").encoded;
      } else if (isProductionEnv()) {
        passwordHash = hashPasswordScrypt(crypto2.randomBytes(24).toString("hex")).encoded;
      } else {
        passwordHash = hashPasswordScrypt("Ativa@123").encoded;
      }
    }
    const fallbackHashes = /* @__PURE__ */ new Set();
    if (!isProductionEnv()) {
      if (seedMatch && DEMO_SEED_PASSWORD_HASHES[seedMatch.id]) {
        fallbackHashes.add(DEMO_SEED_PASSWORD_HASHES[seedMatch.id]);
      }
      if (isMasterAdmin || seedMatch) {
        for (const h of COMMON_PREVIEW_DEMO_HASHES) {
          fallbackHashes.add(h);
        }
      }
    }
    const resolvedSchoolId = this.resolveUserSchoolId({
      school_id: rawUser.school_id || existingRecord?.school_id,
      schoolName: rawUser.schoolName || existingRecord?.schoolName
    });
    const baseRecord = {
      ...existingRecord || {},
      ...rawUser,
      id: isMasterAdmin ? "user-admin" : rawUser.id || existingRecord?.id || `user-${Date.now()}`,
      name: isMasterAdmin ? "Luiz Arruda" : rawUser.name || existingRecord?.name || "Educador ATIVA",
      email: isMasterAdmin ? "luiz@atiiva.com" : emailLower,
      googleEmail: isMasterAdmin ? "luizarrudag13@gmail.com" : rawUser.googleEmail ?? existingRecord?.googleEmail,
      role: isMasterAdmin ? "ADMIN" : (rawUser.role || existingRecord?.role || "PROFESSOR") === "ADMIN" ? "COORDENADOR" : rawUser.role || existingRecord?.role || "PROFESSOR",
      school_id: resolvedSchoolId,
      schoolName: rawUser.schoolName || existingRecord?.schoolName || this.organizations.find((o) => o.id === resolvedSchoolId)?.name || "Escola Municipal de Tempo Integral Futuro Ativo",
      allowedTeams: isMasterAdmin ? ["*"] : rawUser.allowedTeams || existingRecord?.allowedTeams || ["class-1"],
      status: isMasterAdmin ? "active" : rawUser.status || existingRecord?.status || "active",
      passwordHash,
      demoFallbackHashes: Array.from(fallbackHashes)
    };
    delete baseRecord.temporaryPassword;
    delete baseRecord.password;
    return baseRecord;
  }
  getUsers() {
    return this.users;
  }
  findUserById(id) {
    return this.users.find((u) => u.id === id);
  }
  findUserByEmail(email) {
    const lower = String(email || "").trim().toLowerCase();
    if (!lower) return void 0;
    return this.users.find(
      (u) => u.email.toLowerCase() === lower || u.googleEmail?.toLowerCase() === lower
    );
  }
  findUserByIdentifier(identifier) {
    const term = String(identifier || "").trim().toLowerCase();
    if (!term) return void 0;
    return this.users.find(
      (u) => u.email.toLowerCase() === term || u.googleEmail?.toLowerCase() === term || u.registration_number && u.registration_number.toLowerCase() === term
    );
  }
  findMasterAdmin() {
    return this.users.find(
      (u) => u.email?.toLowerCase() === "luiz@atiiva.com" || u.id === "user-admin"
    );
  }
  saveUser(user, options) {
    const idx = this.users.findIndex((u) => u.id === user.id);
    if (idx >= 0) {
      this.users[idx] = user;
    } else if (options?.prepend) {
      this.users.unshift(user);
    } else {
      this.users.push(user);
    }
    this.persist();
    return user;
  }
  upsertUsers(incomingUsers) {
    let changed = false;
    for (const u of incomingUsers) {
      if (!u || typeof u.email !== "string" || !u.email.trim()) continue;
      if (u.isExternalGuest) continue;
      const normalizedEmail = u.email.trim().toLowerCase();
      const safeIncoming = {
        ...u,
        email: u.email.trim(),
        role: u.role === "ADMIN" && normalizedEmail !== "luiz@atiiva.com" ? "COORDENADOR" : u.role
      };
      const idx = this.users.findIndex(
        (existing) => existing.email.toLowerCase() === normalizedEmail
      );
      if (idx >= 0) {
        this.users[idx] = this.migrateUserRecord(safeIncoming, this.users[idx]);
      } else {
        this.users.unshift(this.migrateUserRecord(safeIncoming));
      }
      changed = true;
    }
    if (changed) {
      this.persist();
    }
    return { changed, count: this.users.length };
  }
  deleteUser(id) {
    const idx = this.users.findIndex((u) => u.id === id);
    if (idx < 0) return void 0;
    const deleted = this.users.splice(idx, 1)[0];
    this.persist();
    return deleted;
  }
  deleteUsersByStudentId(studentId) {
    const before = this.users.length;
    this.users = this.users.filter((u) => u.studentId !== studentId);
    const removed = before - this.users.length;
    if (removed > 0) {
      this.persist();
    }
    return removed;
  }
  // ===========================================================================
  // CLASSES
  // ===========================================================================
  getClasses() {
    return this.classes;
  }
  findClassById(id) {
    return this.classes.find((c) => c.id === id);
  }
  saveClass(classroom) {
    const idx = this.classes.findIndex((c) => c.id === classroom.id);
    if (idx >= 0) {
      this.classes[idx] = classroom;
    } else {
      this.classes.push(classroom);
    }
    this.persist();
    return classroom;
  }
  // ===========================================================================
  // STUDENTS
  // ===========================================================================
  getStudents() {
    return this.students;
  }
  findStudentById(id) {
    return this.students.find((s) => s.id === id);
  }
  getStudentsByClassId(classId) {
    return this.students.filter((s) => s.class_id === classId);
  }
  saveStudent(student) {
    const idx = this.students.findIndex((s) => s.id === student.id);
    if (idx >= 0) {
      this.students[idx] = student;
    } else {
      this.students.push(student);
    }
    this.persist();
    return student;
  }
  deleteStudent(id) {
    const idx = this.students.findIndex((s) => s.id === id);
    if (idx < 0) return void 0;
    const deleted = this.students.splice(idx, 1)[0];
    this.persist();
    return deleted;
  }
  // ===========================================================================
  // ASSESSMENTS & RESULTS
  // ===========================================================================
  getAssessments() {
    return this.assessments;
  }
  findAssessmentById(id) {
    return this.assessments.find((a) => a.id === id);
  }
  saveAssessment(assessment, options) {
    const idx = this.assessments.findIndex((a) => a.id === assessment.id);
    if (idx >= 0) {
      this.assessments[idx] = assessment;
    } else if (options?.prepend) {
      this.assessments.unshift(assessment);
    } else {
      this.assessments.push(assessment);
    }
    this.persist();
    return assessment;
  }
  getResults() {
    return this.results;
  }
  getResultsByStudentId(studentId) {
    return this.results.filter((r) => r.student_id === studentId);
  }
  addResult(result) {
    this.results.unshift(result);
    this.persist();
    return result;
  }
  // ===========================================================================
  // LESSON PLANS
  // ===========================================================================
  hydrateLessonPlan(plan) {
    const officialClass = this.classes.find((c) => c.id === plan.class_id);
    const resolvedTeacherId = plan.teacher_id || officialClass?.teacher_id || "teacher-1";
    const officialTeacher = this.users.find((u) => u.id === resolvedTeacherId);
    const validStudentIds = [];
    const hydratedStudentNames = [];
    for (const sid of plan.target_student_ids || []) {
      const std = this.students.find((s) => s.id === sid);
      if (std) {
        validStudentIds.push(std.id);
        hydratedStudentNames.push(std.name);
      }
    }
    const normalizedTargetSkills = Array.from(
      new Set((plan.target_skills || []).map((sk) => normalizeSkillCode(sk)).filter(Boolean))
    );
    const normalizeMoment = (m, momentNumber) => {
      const existingMedia = Array.isArray(m.media_resources) ? m.media_resources : [];
      const extractedMedia = existingMedia.length > 0 ? existingMedia : extractMediaResources(
        m.links,
        m.description,
        Array.isArray(m.materials) ? m.materials.join(" ") : m.materials
      );
      return {
        ...m,
        moment: momentNumber,
        skill_code: m.skill_code ? normalizeSkillCode(m.skill_code) : void 0,
        duration_minutes: Math.max(0, Number(m.duration_minutes) || 0),
        links: m.links ? String(m.links).trim() : void 0,
        media_resources: extractedMedia,
        execution_steps: Array.isArray(m.execution_steps) ? m.execution_steps : void 0
      };
    };
    const hydratedMoments = plan.moments ? {
      moment1: normalizeMoment(plan.moments.moment1, 1),
      moment2: normalizeMoment(plan.moments.moment2, 2),
      moment3: normalizeMoment(plan.moments.moment3, 3),
      moment4: normalizeMoment(plan.moments.moment4, 4)
    } : plan.moments;
    const momentsSum = hydratedMoments ? (hydratedMoments.moment1.duration_minutes || 0) + (hydratedMoments.moment2.duration_minutes || 0) + (hydratedMoments.moment3.duration_minutes || 0) + (hydratedMoments.moment4.duration_minutes || 0) : Number(plan.total_duration_minutes) || 80;
    return {
      ...plan,
      class_id: officialClass?.id || plan.class_id,
      class_name: officialClass ? officialClass.name : plan.class_name,
      teacher_id: officialTeacher?.id || resolvedTeacherId,
      teacher_name: officialTeacher ? officialTeacher.name : plan.teacher_name,
      target_student_ids: validStudentIds.length > 0 ? validStudentIds : plan.target_student_ids || [],
      target_student_names: hydratedStudentNames,
      target_skills: normalizedTargetSkills.length > 0 ? normalizedTargetSkills : ["L1"],
      total_duration_minutes: Math.min(90, Number(plan.total_duration_minutes) || momentsSum || 80),
      moments: hydratedMoments
    };
  }
  getLessonPlans() {
    return this.lessonPlans;
  }
  findLessonPlanById(id) {
    return this.lessonPlans.find((p) => p.id === id);
  }
  saveLessonPlan(plan) {
    const hydrated = this.hydrateLessonPlan(plan);
    const idx = this.lessonPlans.findIndex((p) => p.id === hydrated.id);
    if (idx >= 0) {
      this.lessonPlans[idx] = hydrated;
    } else {
      this.lessonPlans.unshift(hydrated);
    }
    this.persist();
    return hydrated;
  }
  deleteLessonPlan(id) {
    const idx = this.lessonPlans.findIndex((p) => p.id === id);
    if (idx < 0) return void 0;
    const deleted = this.hydrateLessonPlan(this.lessonPlans.splice(idx, 1)[0]);
    this.persist();
    return deleted;
  }
  // ===========================================================================
  // CUSTOM ACTIVITIES (ACERVO DA ESCOLA)
  // ===========================================================================
  getCustomActivities(schoolId, track) {
    let list = [...this.customActivities];
    if (schoolId && schoolId !== "*") {
      list = list.filter((a) => a.school_id === schoolId);
    }
    if (track) {
      const lowerTrack = track.trim().toLowerCase();
      list = list.filter((a) => (a.track || "").toLowerCase() === lowerTrack);
    }
    return list;
  }
  saveCustomActivity(activity) {
    const normalized = {
      ...activity,
      skill_code: normalizeSkillCode(activity.skill_code) || activity.skill_code,
      media_resources: Array.isArray(activity.media_resources) && activity.media_resources.length > 0 ? activity.media_resources : extractMediaResources(activity.links, activity.description, activity.materials)
    };
    const existingIdx = this.customActivities.findIndex((a) => a.id === normalized.id);
    if (existingIdx >= 0) {
      this.customActivities[existingIdx] = normalized;
    } else {
      this.customActivities.unshift(normalized);
    }
    this.persist();
    return normalized;
  }
  // ===========================================================================
  // ADAPTIVE SESSIONS
  // ===========================================================================
  getAdaptiveSessions() {
    return this.adaptiveSessions;
  }
  getAdaptiveSessionById(sessionId) {
    return this.adaptiveSessions[sessionId];
  }
  findUnfinishedAdaptiveSession(studentId, track, assessmentId) {
    return Object.values(this.adaptiveSessions).find(
      (s) => s.student_id === studentId && (!assessmentId || s.assessment_id === assessmentId) && s.track === track && !s.is_finished
    );
  }
  saveAdaptiveSession(session) {
    this.adaptiveSessions[session.id] = session;
    this.persist();
    return session;
  }
  // ===========================================================================
  // AUDIT LOGS (LGPD Art. 14)
  // ===========================================================================
  getAuditLogs(filter) {
    let logs = [...this.auditLogs];
    if (filter?.school_id && filter.school_id !== "*") {
      logs = logs.filter((l) => l.school_id === filter.school_id);
    }
    if (filter?.actor_user_id) {
      logs = logs.filter((l) => l.actor_user_id === filter.actor_user_id);
    }
    if (filter?.action) {
      logs = logs.filter((l) => l.action === filter.action);
    }
    if (filter?.resource_type) {
      logs = logs.filter((l) => l.resource_type === filter.resource_type);
    }
    if (filter?.limit && filter.limit > 0) {
      logs = logs.slice(0, filter.limit);
    }
    return logs;
  }
  appendAuditLog(entry) {
    const record = {
      id: entry.id || `audit-${Date.now()}-${crypto2.randomBytes(3).toString("hex")}`,
      timestamp: entry.timestamp || (/* @__PURE__ */ new Date()).toISOString(),
      actor_user_id: entry.actor_user_id,
      actor_role: entry.actor_role,
      actor_email: entry.actor_email,
      school_id: entry.school_id,
      action: entry.action,
      resource_type: entry.resource_type,
      resource_id: entry.resource_id,
      ip_address: entry.ip_address,
      metadata: entry.metadata
    };
    this.auditLogs.unshift(record);
    if (this.auditLogs.length > MAX_AUDIT_LOGS) {
      this.auditLogs = this.auditLogs.slice(0, MAX_AUDIT_LOGS);
    }
    this.persist();
    return record;
  }
  // ===========================================================================
  // SUPPORTING COLLECTIONS (ATTENDANCE, PORTFOLIO, COMMENTS)
  // ===========================================================================
  getAttendance() {
    return this.attendance;
  }
  saveAttendance(record) {
    const existingIdx = this.attendance.findIndex(
      (r) => r.class_id === record.class_id && r.date === record.date
    );
    if (existingIdx >= 0) {
      this.attendance[existingIdx] = record;
    } else {
      this.attendance.unshift(record);
    }
    this.persist();
    return record;
  }
  getPortfolio() {
    return this.portfolio;
  }
  addPortfolioItem(item) {
    this.portfolio.unshift(item);
    this.persist();
    return item;
  }
  getComments(activityId) {
    if (activityId) {
      return this.comments.filter((c) => c.activity_id === activityId);
    }
    return this.comments;
  }
  addComment(comment) {
    this.comments.push(comment);
    this.persist();
    return comment;
  }
  deleteComment(id) {
    const idx = this.comments.findIndex((c) => c.id === id);
    if (idx < 0) return void 0;
    const deleted = this.comments.splice(idx, 1)[0];
    this.persist();
    return deleted;
  }
};

// server/repositories/index.ts
var singletonRepository = null;
function createDataRepository(providerOverride) {
  const provider = String(providerOverride || process.env.DB_PROVIDER || "json").trim().toLowerCase();
  if (provider === "json" || !provider) {
    return new JsonFileRepository();
  }
  if (provider === "postgres" || provider === "supabase") {
    console.warn(
      `[DataRepositoryFactory] DB_PROVIDER="${provider}" configurado sem adaptador SQL ativo neste ambiente; utilizando JsonFileRepository como fallback seguro. Aplique database/schema.sql no PostgreSQL/Supabase e conecte o adaptador correspondente em produ\xE7\xE3o.`
    );
    return new JsonFileRepository();
  }
  console.warn(
    `[DataRepositoryFactory] DB_PROVIDER desconhecido ("${provider}"); utilizando "json" por padr\xE3o.`
  );
  return new JsonFileRepository();
}
function getDataRepository() {
  if (!singletonRepository) {
    singletonRepository = createDataRepository();
  }
  return singletonRepository;
}

// server/firebaseAdmin.ts
import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
var cachedApp = null;
var initAttempted = false;
var initError = null;
function parseServiceAccountFromEnv() {
  const rawJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (rawJson) {
    try {
      const parsed = JSON.parse(rawJson);
      const projectId2 = String(parsed.project_id || parsed.projectId || "").trim();
      const clientEmail2 = String(parsed.client_email || parsed.clientEmail || "").trim();
      const privateKey = String(parsed.private_key || parsed.privateKey || "").replace(/\\n/g, "\n").trim();
      if (!projectId2 || !clientEmail2 || !privateKey) {
        initError = "FIREBASE_SERVICE_ACCOUNT_JSON incompleto: project_id, client_email e private_key s\xE3o obrigat\xF3rios.";
        return null;
      }
      return {
        projectId: projectId2,
        clientEmail: clientEmail2,
        privateKey
      };
    } catch (err) {
      initError = `FIREBASE_SERVICE_ACCOUNT_JSON inv\xE1lido: ${err?.message || "erro de parsing JSON"}`;
      return null;
    }
  }
  const projectId = process.env.FIREBASE_PROJECT_ID?.trim();
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim();
  const rawPrivateKey = process.env.FIREBASE_PRIVATE_KEY?.trim();
  if (projectId || clientEmail || rawPrivateKey) {
    if (!projectId || !clientEmail || !rawPrivateKey) {
      initError = "Configura\xE7\xE3o Firebase Admin incompleta: defina FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL e FIREBASE_PRIVATE_KEY.";
      return null;
    }
    return {
      projectId,
      clientEmail,
      privateKey: rawPrivateKey.replace(/\\n/g, "\n")
    };
  }
  return null;
}
function getFirebaseAdminApp() {
  if (cachedApp) return cachedApp;
  const existingApps = getApps();
  if (existingApps.length > 0) {
    cachedApp = existingApps[0];
    return cachedApp;
  }
  if (initAttempted) {
    return null;
  }
  initAttempted = true;
  const serviceAccount = parseServiceAccountFromEnv();
  if (!serviceAccount) {
    if (!initError) {
      initError = "Credenciais do Firebase Admin n\xE3o configuradas (defina FIREBASE_SERVICE_ACCOUNT_JSON ou FIREBASE_PROJECT_ID + FIREBASE_CLIENT_EMAIL + FIREBASE_PRIVATE_KEY).";
    }
    return null;
  }
  try {
    cachedApp = initializeApp({
      credential: cert(serviceAccount),
      projectId: serviceAccount.projectId
    });
    initError = null;
    return cachedApp;
  } catch (err) {
    initError = `Falha ao inicializar Firebase Admin SDK: ${err?.message || String(err)}`;
    return null;
  }
}
async function verifyFirebaseIdToken(idToken) {
  const cleanToken = String(idToken || "").trim();
  if (!cleanToken) {
    throw new Error("ID Token ausente.");
  }
  const app2 = getFirebaseAdminApp();
  if (!app2) {
    throw new Error(
      initError || "Firebase Admin n\xE3o configurado no servidor para validar tokens Google."
    );
  }
  return getAuth(app2).verifyIdToken(cleanToken, true);
}

// server.ts
dotenv.config();
var __filename3 = fileURLToPath3(import.meta.url);
var __dirname3 = path3.dirname(__filename3);
var app = express();
app.set("trust proxy", 1);
var PORT = Number(process.env.PORT) || 3e3;
app.use(express.json({ limit: "15mb" }));
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  if (req.path.startsWith("/api") || process.env.NODE_ENV === "production") {
    res.setHeader("X-Frame-Options", "SAMEORIGIN");
  }
  next();
});
var repo = getDataRepository();
var dbActivities = [
  ...SEED_ACTIVITIES,
  ...ALL_COMPETENCY_ACTIVITIES.filter(
    (a) => !SEED_ACTIVITIES.some((sa) => sa.skill_code === a.skill_code)
  )
];
function resolveUserSchoolId(user) {
  return repo.resolveUserSchoolId(user);
}
function getRequestIp(req) {
  const fwd = req.headers["x-forwarded-for"];
  if (typeof fwd === "string" && fwd.trim()) {
    return fwd.split(",")[0].trim();
  }
  return req.socket?.remoteAddress || "unknown";
}
function verifyUserPassword(user, candidatePassword) {
  if (!user || !candidatePassword) return false;
  const cleanPass = String(candidatePassword).trim();
  if (!cleanPass) return false;
  if (user.passwordHash && verifyPasswordScrypt(cleanPass, user.passwordHash)) {
    return true;
  }
  if (process.env.NODE_ENV !== "production" && Array.isArray(user.demoFallbackHashes)) {
    for (const fallbackHash of user.demoFallbackHashes) {
      if (verifyPasswordScrypt(cleanPass, fallbackHash)) {
        return true;
      }
    }
  }
  return false;
}
var SESSION_TTL_MS = 12 * 60 * 60 * 1e3;
var activeSessions = /* @__PURE__ */ new Map();
function issueSessionToken(userId) {
  const now = Date.now();
  for (const [tok, sess] of activeSessions.entries()) {
    if (sess.expiresAt <= now) {
      activeSessions.delete(tok);
    }
  }
  const token = crypto3.randomBytes(32).toString("hex");
  activeSessions.set(token, {
    userId,
    createdAt: now,
    expiresAt: now + SESSION_TTL_MS
  });
  return token;
}
function revokeSessionToken(token) {
  if (!token) return false;
  return activeSessions.delete(token);
}
function extractBearerToken(req) {
  const authHeader = (req.header("authorization") || "").trim();
  if (!authHeader.toLowerCase().startsWith("bearer ")) {
    return null;
  }
  const token = authHeader.slice(7).trim();
  return token || null;
}
function hydrateLessonPlan(plan) {
  return repo.hydrateLessonPlan(plan);
}
var ai = new GoogleGenAI2({
  apiKey: process.env.GEMINI_API_KEY || "",
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build"
    }
  }
});
function extractUserFromRequest(req) {
  const token = extractBearerToken(req);
  if (!token) return void 0;
  const session = activeSessions.get(token);
  if (!session) return void 0;
  if (session.expiresAt <= Date.now()) {
    activeSessions.delete(token);
    return void 0;
  }
  return repo.findUserById(session.userId);
}
function requireAuth(req, res, next) {
  const user = extractUserFromRequest(req);
  if (!user) {
    return res.status(401).json({
      error: "N\xE3o autenticado: Token de sess\xE3o ausente, expirado ou inv\xE1lido. Fa\xE7a login novamente."
    });
  }
  if (user.status === "blocked") {
    return res.status(403).json({
      error: "Acesso bloqueado: As credenciais desta conta foram revogadas pelo Administrador Global do Sistema."
    });
  }
  req.authUser = user;
  next();
}
function requireWriteAccess(req, res, next) {
  const user = req.authUser || extractUserFromRequest(req);
  if (!user) {
    return res.status(401).json({
      error: "N\xE3o autenticado: Fa\xE7a login para executar esta opera\xE7\xE3o."
    });
  }
  if (user.isExternalGuest) {
    return res.status(403).json({
      error: "Acesso negado (HTTP 403 Forbidden \u2014 Modo Visualiza\xE7\xE3o): Contas de Professor Convidado possuem acesso estritamente somente-leitura e n\xE3o podem criar, editar ou excluir dados.",
      isGuestBlocked: true
    });
  }
  const roleUpper = String(user.role || "").toUpperCase();
  if (roleUpper === "ALUNO" || roleUpper === "STUDENT") {
    return res.status(403).json({
      error: "Acesso negado (HTTP 403 Forbidden \u2014 RBAC): Contas com perfil ALUNO n\xE3o possuem permiss\xE3o de escrita em rotas docentes ou administrativas."
    });
  }
  req.authUser = user;
  next();
}
function requireRole(...allowedRoles) {
  const normalizedAllowed = new Set(
    allowedRoles.map((r) => String(r || "").trim().toUpperCase()).filter(Boolean)
  );
  return (req, res, next) => {
    const user = req.authUser || extractUserFromRequest(req);
    if (!user) {
      return res.status(401).json({
        error: "N\xE3o autenticado: Fa\xE7a login para acessar este recurso."
      });
    }
    const roleUpper = String(user.role || "").trim().toUpperCase();
    const isMasterAdmin = roleUpper === "ADMIN" || user.id === "user-admin" || user.email?.toLowerCase() === "luiz@atiiva.com";
    const effectiveRole = isMasterAdmin ? "ADMIN" : roleUpper;
    if (!normalizedAllowed.has(effectiveRole)) {
      return res.status(403).json({
        error: `Acesso negado (HTTP 403 Forbidden \u2014 RBAC): Esta opera\xE7\xE3o exige um dos perfis autorizados (${Array.from(normalizedAllowed).join(", ")}).`
      });
    }
    req.authUser = user;
    next();
  };
}
function requireSchoolScope(req, res, next) {
  const user = req.authUser || extractUserFromRequest(req);
  if (!user) {
    return res.status(401).json({
      error: "N\xE3o autenticado: Fa\xE7a login para consultar recursos com escopo escolar."
    });
  }
  const roleUpper = String(user.role || "").toUpperCase();
  const isGlobalAdmin = roleUpper === "ADMIN" || user.id === "user-admin" || user.email?.toLowerCase() === "luiz@atiiva.com";
  const userSchoolId = resolveUserSchoolId(user);
  const allowedTeams = Array.isArray(user.allowedTeams) ? user.allowedTeams : [];
  const allClasses = repo.getClasses();
  if (isGlobalAdmin) {
    req.schoolScope = {
      isGlobalAdmin: true,
      schoolId: "*",
      allowedTeams: ["*"],
      allowedClassIds: new Set(allClasses.map((c) => c.id))
    };
    return next();
  }
  const schoolClasses = allClasses.filter((cls) => {
    const clsSchoolId = cls.school_id || repo.findOrganizationByName(cls.school_name || "")?.id || "org-1";
    return clsSchoolId === userSchoolId;
  });
  const hasWildcardTeam = allowedTeams.includes("*") || roleUpper === "DIRETOR";
  const scopedClasses = hasWildcardTeam ? schoolClasses : schoolClasses.filter(
    (cls) => allowedTeams.includes(cls.id) || cls.teacher_id === user.id
  );
  req.schoolScope = {
    isGlobalAdmin: false,
    schoolId: userSchoolId,
    allowedTeams,
    allowedClassIds: new Set(scopedClasses.map((c) => c.id))
  };
  next();
}
app.use("/api", (req, res, next) => {
  const isMutationMethod = ["POST", "PUT", "PATCH", "DELETE"].includes(req.method.toUpperCase());
  if (!isMutationMethod) return next();
  const openPaths = ["/auth/login", "/auth/google", "/auth/logout", "/activities/search"];
  const isPrintableSheetRead = /^\/activities\/[^/]+\/printable-sheet$/i.test(req.path) && String(req.query.forceRegenerate || "").toLowerCase() !== "true" && req.body?.forceRegenerate !== true;
  if (openPaths.includes(req.path) || isPrintableSheetRead) {
    return next();
  }
  const user = extractUserFromRequest(req);
  if (user?.isExternalGuest) {
    return res.status(403).json({
      error: "Acesso negado (HTTP 403 Forbidden \u2014 Modo Visualiza\xE7\xE3o): Professor Convidado n\xE3o possui permiss\xE3o para executar opera\xE7\xF5es de escrita.",
      isGuestBlocked: true
    });
  }
  next();
});
var KnowledgeTrackSchema = z2.enum([
  "Leitura",
  "Matem\xE1tica",
  "Reda\xE7\xE3o",
  "Ingl\xEAs",
  "Descoberta",
  "Habilidades para a Vida",
  "Linguagens"
]);
var NormalizedSkillCodeSchema = z2.string().trim().min(1, "O c\xF3digo de compet\xEAncia n\xE3o pode ser vazio.").transform((code) => normalizeSkillCode(code)).refine((code) => code.length > 0, {
  message: "C\xF3digo de compet\xEAncia inv\xE1lido ap\xF3s normaliza\xE7\xE3o."
});
var MapaAssessmentWriteSchema = z2.object({
  title: z2.string().trim().min(1).default("Avalia\xE7\xE3o MAPA Adaptativo"),
  class_id: z2.string().trim().min(1, "O identificador da turma (class_id) \xE9 obrigat\xF3rio."),
  target_type: z2.enum(["class", "student", "group"]).default("class"),
  target_ids: z2.array(z2.string().trim().min(1)).default([]),
  track: KnowledgeTrackSchema.default("Leitura"),
  skill_codes: z2.array(NormalizedSkillCodeSchema).min(1, "Informe ao menos um c\xF3digo de compet\xEAncia (skill_codes)."),
  scheduled_date: z2.string().trim().optional(),
  notes: z2.string().optional().default("")
});
var MapaResultWriteSchema = z2.object({
  assessment_id: z2.string().trim().min(1, "O identificador da avalia\xE7\xE3o (assessment_id) \xE9 obrigat\xF3rio."),
  student_id: z2.string().trim().min(1, "O identificador do estudante (student_id) \xE9 obrigat\xF3rio."),
  score: z2.coerce.number().min(0, "A pontua\xE7\xE3o m\xEDnima permitida \xE9 0.").max(100, "A pontua\xE7\xE3o m\xE1xima permitida \xE9 100."),
  mastered_skills: z2.array(NormalizedSkillCodeSchema).default([]),
  teacher_notes: z2.string().optional().default("Demonstrou prontid\xE3o e avan\xE7o consistente.")
});
var ExecutionStepSchema = z2.object({
  stepNumber: z2.coerce.number().int().min(1),
  title: z2.string().trim().min(1),
  durationMinutes: z2.coerce.number().positive().optional(),
  instruction: z2.string().trim().min(1)
});
var MediaResourceItemSchema = z2.object({
  type: z2.enum(["youtube", "drive", "link"]),
  url: z2.string().trim().min(1),
  youtubeId: z2.string().optional(),
  label: z2.string().trim().default("Recurso Externo")
});
var LessonMomentActivitySchema = z2.object({
  moment: z2.union([z2.literal(1), z2.literal(2), z2.literal(3), z2.literal(4)]),
  moment_name: z2.string().trim().min(1, "O nome do momento \xE9 obrigat\xF3rio."),
  activity_id: z2.string().optional(),
  activity_name: z2.string().trim().min(1, "O nome da atividade do momento \xE9 obrigat\xF3rio."),
  skill_code: z2.string().trim().optional().transform((v) => v ? normalizeSkillCode(v) : void 0),
  skill_name: z2.string().optional(),
  track: KnowledgeTrackSchema.optional(),
  duration_minutes: z2.coerce.number().min(0, "A dura\xE7\xE3o do momento n\xE3o pode ser negativa.").max(90, "A dura\xE7\xE3o de um \xFAnico momento n\xE3o pode exceder 90 minutos."),
  materials: z2.union([z2.string(), z2.array(z2.string())]).optional(),
  description: z2.string().default(""),
  step_by_step: z2.array(z2.string()).optional(),
  execution_steps: z2.array(ExecutionStepSchema).optional(),
  scaffolding: z2.string().optional(),
  challenge: z2.string().optional(),
  requires_printable_sheet: z2.boolean().optional(),
  links: z2.string().optional(),
  media_resources: z2.array(MediaResourceItemSchema).optional(),
  created_by_ai: z2.boolean().optional(),
  used_fallback: z2.boolean().optional()
});
var CustomActivityWriteSchema = z2.object({
  id: z2.string().trim().optional(),
  track: KnowledgeTrackSchema.default("Leitura"),
  skill_code: z2.string().trim().min(1).transform((v) => normalizeSkillCode(v) || v),
  skill_name: z2.string().optional(),
  title: z2.string().trim().min(1, "O t\xEDtulo da atividade \xE9 obrigat\xF3rio."),
  description: z2.string().trim().default(""),
  materials: z2.union([z2.string(), z2.array(z2.string())]).default(""),
  duration_minutes: z2.coerce.number().min(5).max(90).default(35),
  required_level: z2.enum([
    "Desbravador",
    "Mochileiro",
    "Navegador",
    "Mergulhador",
    "Alpinista",
    "Aviador",
    "Astronauta"
  ]).default("Mochileiro"),
  target_group_size: z2.string().trim().default("Duplas ou pequenos grupos"),
  execution_steps: z2.array(ExecutionStepSchema).optional(),
  step_by_step: z2.array(z2.string()).optional(),
  scaffolding: z2.string().optional(),
  challenge: z2.string().optional(),
  links: z2.string().optional(),
  media_resources: z2.array(MediaResourceItemSchema).optional(),
  requires_printable_sheet: z2.boolean().optional(),
  created_by_ai: z2.boolean().default(true)
});
var LessonPlanWriteSchema = z2.object({
  id: z2.string().trim().optional(),
  title: z2.string().trim().min(1, "O t\xEDtulo do plano de aula \xE9 obrigat\xF3rio.").default("Plano de Aula Modular ZDP"),
  class_id: z2.string().trim().min(1, "O identificador da turma (class_id) \xE9 obrigat\xF3rio."),
  class_name: z2.string().optional(),
  teacher_id: z2.string().trim().optional(),
  teacher_name: z2.string().optional(),
  date: z2.string().trim().optional(),
  week_range: z2.string().trim().optional(),
  target_student_ids: z2.array(z2.string().trim().min(1)).default([]),
  target_student_names: z2.array(z2.string()).optional(),
  primary_track: KnowledgeTrackSchema.default("Leitura"),
  target_skills: z2.array(NormalizedSkillCodeSchema).min(1, "Informe ao menos uma compet\xEAncia alvo (target_skills).").default(["L1"]),
  total_duration_minutes: z2.coerce.number().positive("A dura\xE7\xE3o total deve ser maior que 0 minutos.").max(90, "A dura\xE7\xE3o total do plano de aula (total_duration_minutes) n\xE3o pode exceder 90 minutos.").default(80),
  moments: z2.object({
    moment1: LessonMomentActivitySchema,
    moment2: LessonMomentActivitySchema,
    moment3: LessonMomentActivitySchema,
    moment4: LessonMomentActivitySchema
  }).optional(),
  general_notes: z2.string().optional().default(""),
  google_sheets_url: z2.string().optional(),
  google_sheets_synced: z2.boolean().optional()
}).superRefine((data, ctx) => {
  if (data.total_duration_minutes > 90) {
    ctx.addIssue({
      code: z2.ZodIssueCode.custom,
      path: ["total_duration_minutes"],
      message: `A dura\xE7\xE3o total informada (${data.total_duration_minutes} min) excede o limite m\xE1ximo de 90 minutos.`
    });
  }
  if (data.moments) {
    const sumMoments = (data.moments.moment1.duration_minutes || 0) + (data.moments.moment2.duration_minutes || 0) + (data.moments.moment3.duration_minutes || 0) + (data.moments.moment4.duration_minutes || 0);
    if (sumMoments > 90) {
      ctx.addIssue({
        code: z2.ZodIssueCode.custom,
        path: ["moments"],
        message: `A soma das dura\xE7\xF5es dos 4 momentos (${sumMoments} min) excede o limite m\xE1ximo permitido de 90 minutos (01:30h).`
      });
    }
  }
});
var LessonPlanCheckinSchema = z2.object({
  presentStudentIds: z2.array(z2.string().trim().min(1)).default([]),
  masteredByStudent: z2.record(z2.string().trim().min(1), z2.array(NormalizedSkillCodeSchema)).default({}),
  teacherObservation: z2.string().trim().max(4e3).optional().default(""),
  completedAt: z2.string().trim().optional()
});
var swaggerSpec = {
  openapi: "3.0.0",
  info: {
    title: "ATIVA - API REST Educacional (ODS 4 & ZDP Vygotsky)",
    version: "2.0.0",
    description: "API REST da Plataforma ATIVA para Gest\xE3o de Turmas, Chamada Escolar, Avalia\xE7\xE3o Formativa Adaptativa MAPA e Planejamento ZDP alinhado \xE0 BNCC e ao ODS 4 (Educa\xE7\xE3o de Qualidade)."
  },
  servers: [
    {
      url: "http://localhost:3000",
      description: "Servidor Local de Desenvolvimento"
    }
  ],
  components: {
    securitySchemes: {
      BearerAuth: {
        type: "http",
        scheme: "bearer",
        description: "Token opaco aleat\xF3rio emitido pelo servidor no login."
      }
    }
  },
  paths: {
    "/api/auth/login": {
      post: {
        summary: "Autentica\xE7\xE3o de Usu\xE1rio (RBAC)",
        description: "Autentica Diretor, Coordenador, Professor ou Aluno via scryptSync + timingSafeEqual.",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  email: { type: "string", example: "carlos@ativa.edu.br" },
                  password: { type: "string", example: "Ativa@123" }
                }
              }
            }
          }
        },
        responses: {
          200: { description: "Usu\xE1rio autenticado com sucesso (sanitizado)." }
        }
      }
    },
    "/api/classes": {
      get: {
        summary: "Lista turmas do professor logado (Multi-tenancy por school_id e allowedTeams)",
        responses: { 200: { description: "Lista de turmas vinculadas." } }
      },
      post: {
        summary: "Cria\xE7\xE3o de nova turma escolar",
        responses: { 201: { description: "Turma criada com sucesso." } }
      }
    },
    "/api/students": {
      get: {
        summary: "Lista estudantes de uma turma com seus n\xEDveis e compet\xEAncias",
        parameters: [
          {
            name: "class_id",
            in: "query",
            required: false,
            schema: { type: "string" }
          }
        ],
        responses: { 200: { description: "Lista de alunos com profici\xEAncias." } }
      }
    },
    "/api/attendance": {
      get: {
        summary: "Consulta registros de chamada e frequ\xEAncia escolar",
        parameters: [
          { name: "class_id", in: "query", schema: { type: "string" } },
          { name: "date", in: "query", schema: { type: "string" } }
        ],
        responses: { 200: { description: "Hist\xF3rico de assiduidade." } }
      },
      post: {
        summary: "Registra frequ\xEAncia di\xE1ria dos estudantes na turma",
        responses: { 200: { description: "Chamada registrada com sucesso." } }
      }
    },
    "/api/mapa-assessments": {
      post: {
        summary: "Agenda ou aplica uma avalia\xE7\xE3o formativa MAPA",
        responses: { 201: { description: "MAPA criado/agendado." } }
      }
    },
    "/api/mapa-results": {
      post: {
        summary: "Registra notas e atualiza automaticamente profici\xEAncias e n\xEDvel do aluno",
        responses: { 200: { description: "Resultados salvos e n\xEDvel atualizado." } }
      }
    },
    "/api/planner/recommend": {
      get: {
        summary: "Recomenda atividades baseadas na Zona de Desenvolvimento Proximal (ZDP)",
        parameters: [
          { name: "students", in: "query", required: true, schema: { type: "string" } },
          { name: "skill", in: "query", required: true, schema: { type: "string" } }
        ],
        responses: { 200: { description: "Plano com 4 momentos e media\xE7\xE3o." } }
      }
    }
  }
};
app.use("/api/docs", swaggerUi.serve, swaggerUi.setup(swaggerSpec));
app.post("/api/auth/login", (req, res) => {
  const { identifier, email, registration_number, password } = req.body;
  const term = (identifier || email || registration_number || "").trim().toLowerCase();
  if (!term) {
    return res.status(400).json({
      error: "Por favor, informe seu e-mail institucional ou n\xFAmero de matr\xEDcula."
    });
  }
  const cleanPass = (password || "").trim();
  if (!cleanPass) {
    return res.status(400).json({
      error: "Por favor, informe sua senha de acesso."
    });
  }
  let user = repo.findUserByIdentifier(term);
  if (!user && (term === "luiz@atiiva.com" || term === "luiz@ativa.com" || term === "luizarrudag13@gmail.com" || term === "luiz.arruda@edu.pbh.gov.br")) {
    user = repo.findMasterAdmin();
  }
  if (!user) {
    return res.status(401).json({
      error: "Nenhuma conta encontrada com este e-mail ou matr\xEDcula. Verifique os dados digitados."
    });
  }
  if (user.status === "blocked") {
    return res.status(403).json({
      error: "Acesso bloqueado: As credenciais desta conta foram revogadas ou bloqueadas pelo Administrador Global do Sistema."
    });
  }
  const isMatch = verifyUserPassword(user, cleanPass);
  if (!isMatch) {
    return res.status(401).json({
      error: "Senha incorreta para esta conta. Verifique sua senha e tente novamente."
    });
  }
  const token = issueSessionToken(user.id);
  res.json({ token, user: sanitizeUser(user) });
});
app.post("/api/auth/google", async (req, res) => {
  const rawIdToken = typeof req.body?.idToken === "string" ? req.body.idToken.trim() : "";
  const avatar = typeof req.body?.avatar === "string" ? req.body.avatar : void 0;
  if (!rawIdToken) {
    return res.status(401).json({
      error: "Token de autentica\xE7\xE3o Google (idToken) ausente. Fa\xE7a login novamente com sua conta Google."
    });
  }
  let verifiedEmail = "";
  let verifiedPicture;
  try {
    const decoded = await verifyFirebaseIdToken(rawIdToken);
    verifiedEmail = String(decoded.email || "").trim().toLowerCase();
    verifiedPicture = typeof decoded.picture === "string" ? decoded.picture : void 0;
  } catch (err) {
    console.warn("[Auth/Google] Falha na verifica\xE7\xE3o criptogr\xE1fica do idToken:", err?.message || err);
    return res.status(401).json({
      error: "Token Google inv\xE1lido, expirado ou n\xE3o verific\xE1vel pelo servidor. Fa\xE7a login novamente."
    });
  }
  if (!verifiedEmail) {
    return res.status(401).json({
      error: "O token Google verificado n\xE3o cont\xE9m um e-mail v\xE1lido."
    });
  }
  let user = repo.findUserByEmail(verifiedEmail);
  if (!user && (verifiedEmail === "luizarrudag13@gmail.com" || verifiedEmail === "luiz@atiiva.com" || verifiedEmail === "luiz@ativa.com" || verifiedEmail === "luiz.arruda@edu.pbh.gov.br")) {
    user = repo.findMasterAdmin();
  }
  if (!user) {
    return res.status(403).json({
      error: "ACCOUNT_NOT_REGISTERED",
      email: verifiedEmail,
      message: "Sua conta Google ainda n\xE3o est\xE1 cadastrada na plataforma ATIVA. Entre em contato com nosso time comercial para liberar o acesso da sua escola."
    });
  }
  if (user.status === "blocked") {
    return res.status(403).json({
      error: "Acesso bloqueado: As credenciais desta conta foram revogadas ou bloqueadas pelo Administrador Global do Sistema."
    });
  }
  const resolvedAvatar = verifiedPicture || avatar;
  if (resolvedAvatar && (!user.avatar || user.avatar.includes("dicebear"))) {
    user.avatar = resolvedAvatar;
    repo.saveUser(user);
  }
  const token = issueSessionToken(user.id);
  res.json({ token, user: sanitizeUser(user) });
});
app.get("/api/auth/me", requireAuth, (req, res) => {
  res.json({ user: sanitizeUser(req.authUser) });
});
app.post("/api/auth/logout", (req, res) => {
  const token = extractBearerToken(req);
  if (token) {
    revokeSessionToken(token);
  }
  res.json({ success: true });
});
app.post("/api/auth/switch-profile", requireAuth, requireRole("ADMIN"), (req, res) => {
  const currentUser = req.authUser;
  const currentRole = String(currentUser.role || "").toUpperCase();
  const isProduction = process.env.NODE_ENV === "production";
  if (isProduction) {
    return res.status(403).json({
      error: "Acesso negado (HTTP 403 Forbidden \u2014 Hardening de Produ\xE7\xE3o): A altern\xE2ncia de perfil \xE9 desabilitada em produ\xE7\xE3o."
    });
  }
  const targetUserId = String(req.body?.userId || "").trim();
  if (!targetUserId) {
    return res.status(400).json({ error: "ID do usu\xE1rio alvo \xE9 obrigat\xF3rio." });
  }
  const targetUser = repo.findUserById(targetUserId);
  if (!targetUser) {
    return res.status(404).json({ error: "Usu\xE1rio alvo n\xE3o encontrado." });
  }
  if (targetUser.status === "blocked") {
    return res.status(403).json({ error: "Conta alvo bloqueada pelo Administrador." });
  }
  const targetRole = String(targetUser.role || "").toUpperCase();
  const oldToken = extractBearerToken(req);
  if (oldToken) {
    revokeSessionToken(oldToken);
  }
  const newToken = issueSessionToken(targetUser.id);
  repo.appendAuditLog({
    actor_user_id: currentUser.id,
    actor_role: currentRole,
    actor_email: currentUser.email,
    school_id: resolveUserSchoolId(currentUser),
    action: "AUTH_SWITCH_PROFILE",
    resource_type: "user",
    resource_id: targetUser.id,
    ip_address: getRequestIp(req),
    metadata: {
      targetRole,
      environment: process.env.NODE_ENV || "development"
    }
  });
  res.json({ token: newToken, user: sanitizeUser(targetUser) });
});
app.post("/api/users/sync", requireAuth, requireRole("ADMIN"), (req, res) => {
  const { users } = req.body;
  if (Array.isArray(users)) {
    repo.upsertUsers(users);
  }
  const allUsers = repo.getUsers();
  res.json({ success: true, count: allUsers.length, users: sanitizeUsers(allUsers) });
});
app.get("/api/organizations", requireAuth, requireSchoolScope, (req, res) => {
  const scope = req.schoolScope;
  const allOrgs = repo.getOrganizations();
  const scopedOrgs = scope.isGlobalAdmin ? allOrgs : allOrgs.filter((org) => org.id === scope.schoolId);
  res.json(scopedOrgs);
});
app.post(
  "/api/organizations",
  requireAuth,
  requireWriteAccess,
  requireRole("ADMIN"),
  (req, res) => {
    const { name, cnpj, phone, email, contact_person, address } = req.body;
    if (!name) {
      return res.status(400).json({ error: "Nome da organiza\xE7\xE3o/escola \xE9 obrigat\xF3rio." });
    }
    const newOrg = {
      id: `org-${Date.now()}`,
      name,
      cnpj: cnpj || "",
      phone: phone || "",
      email: email || "",
      contact_person: contact_person || "",
      address: address || {
        street: "",
        number: "",
        neighborhood: "",
        city: "",
        state: "",
        zipCode: ""
      },
      created_at: (/* @__PURE__ */ new Date()).toISOString()
    };
    repo.createOrganization(newOrg);
    res.status(201).json(newOrg);
  }
);
app.get("/api/users", requireAuth, requireSchoolScope, (req, res) => {
  const scope = req.schoolScope;
  const allUsers = repo.getUsers();
  const scopedUsers = scope.isGlobalAdmin ? allUsers : allUsers.filter((u) => resolveUserSchoolId(u) === scope.schoolId);
  res.json(sanitizeUsers(scopedUsers));
});
app.post(
  "/api/users",
  requireAuth,
  requireWriteAccess,
  requireRole("ADMIN", "DIRETOR"),
  requireSchoolScope,
  (req, res) => {
    const scope = req.schoolScope;
    const { name, email, schoolName, school_id, role, allowedTeams, specialty, phone, age, password } = req.body;
    const requestedRoleUpper = String(role || "PROFESSOR").trim().toUpperCase();
    if (!scope.isGlobalAdmin && requestedRoleUpper === "ADMIN") {
      return res.status(403).json({
        error: "Acesso negado (RBAC): Apenas o Administrador Global pode criar contas com perfil ADMIN."
      });
    }
    if (!scope.isGlobalAdmin && school_id && school_id !== scope.schoolId) {
      return res.status(403).json({
        error: "Acesso negado (Escopo Multi-Tenant): Diretores s\xF3 podem cadastrar usu\xE1rios em sua pr\xF3pria escola."
      });
    }
    if (!scope.isGlobalAdmin && Array.isArray(allowedTeams) && allowedTeams.some((tid) => tid !== "*" && !scope.allowedClassIds.has(tid))) {
      return res.status(403).json({
        error: "Acesso negado (Escopo Multi-Tenant): Uma ou mais turmas informadas em allowedTeams n\xE3o pertencem \xE0 sua escola."
      });
    }
    const normalizedEmail = (email || "").trim().toLowerCase();
    if (!normalizedEmail) {
      return res.status(400).json({ error: "O e-mail institucional \xE9 obrigat\xF3rio para cadastrar um usu\xE1rio." });
    }
    const emailExists = repo.getUsers().some((u) => u.email.trim().toLowerCase() === normalizedEmail);
    if (emailExists) {
      return res.status(400).json({
        error: `O e-mail "${normalizedEmail}" j\xE1 est\xE1 cadastrado no sistema. N\xE3o \xE9 permitido cadastrar o mesmo e-mail duas vezes.`
      });
    }
    const currentYear = (/* @__PURE__ */ new Date()).getFullYear();
    const randomSeq = Math.floor(1e3 + Math.random() * 9e3);
    const registration_number = req.body.registration_number || `ATV-${currentYear}-${randomSeq}`;
    const rawInitialPassword = password?.trim() || req.body.temporaryPassword?.trim() || `Ativa@${randomSeq}`;
    let studentId = void 0;
    const defaultOrgId = repo.getOrganizations()[0]?.id || "org-1";
    const effectiveSchoolId = scope.isGlobalAdmin ? school_id || defaultOrgId : scope.schoolId;
    let resolvedSchoolName = schoolName;
    const org = repo.findOrganizationById(effectiveSchoolId);
    if (org) {
      resolvedSchoolName = org.name;
    } else if (!resolvedSchoolName) {
      resolvedSchoolName = "Escola Municipal de Tempo Integral Futuro Ativo";
    }
    const scopedClasses = scope.isGlobalAdmin ? repo.getClasses() : repo.getClasses().filter((c) => scope.allowedClassIds.has(c.id));
    const firstClassId = scopedClasses[0]?.id || "class-1";
    const userRole = requestedRoleUpper === "ADMIN" ? "COORDENADOR" : role || "PROFESSOR";
    const defaultAllowedTeams = userRole === "DIRETOR" ? ["*"] : allowedTeams && allowedTeams.length > 0 ? allowedTeams : [firstClassId];
    if (userRole === "ALUNO" || userRole === "student") {
      const classId = allowedTeams && allowedTeams.length > 0 ? allowedTeams[0] : firstClassId;
      studentId = `std-${Date.now()}`;
      const parsedAge = age ? Number(age) : 8;
      const newStudent = {
        id: studentId,
        name: name || "Novo Estudante",
        class_id: classId,
        current_level: "Desbravador",
        avatar: `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(name || "student")}`,
        registration_number,
        birth_date: `${currentYear - parsedAge}-05-10`,
        age: parsedAge,
        last_assessment_score: 80,
        mastered_skills: ["L1"]
      };
      repo.saveStudent(newStudent);
    }
    const newUser = repo.migrateUserRecord({
      id: `user-${Date.now()}`,
      name: name || "Novo Usu\xE1rio ATIVA",
      email: normalizedEmail,
      role: userRole,
      schoolName: resolvedSchoolName,
      school_id: effectiveSchoolId,
      avatar: userRole === "ALUNO" ? `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(name || "student")}` : `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(name || "user")}`,
      specialty: specialty || (userRole === "ALUNO" ? "Estudante Matriculado" : "Equipe Pedag\xF3gica"),
      studentId,
      registration_number,
      allowedTeams: allowedTeams || defaultAllowedTeams,
      status: "active",
      password: rawInitialPassword,
      phone: phone || "",
      age: age ? Number(age) : void 0,
      created_at: (/* @__PURE__ */ new Date()).toISOString()
    });
    repo.saveUser(newUser, { prepend: true });
    res.status(201).json(sanitizeUser(newUser));
  }
);
app.post(
  "/api/users/:id/toggle-status",
  requireAuth,
  requireWriteAccess,
  requireRole("ADMIN", "DIRETOR"),
  requireSchoolScope,
  (req, res) => {
    const scope = req.schoolScope;
    const { id } = req.params;
    const user = repo.findUserById(id);
    if (!user) {
      return res.status(404).json({ error: "Usu\xE1rio n\xE3o encontrado." });
    }
    if (user.id === "user-admin" || String(user.role || "").toUpperCase() === "ADMIN") {
      return res.status(403).json({ error: "N\xE3o \xE9 permitido bloquear a conta de Administrador Global." });
    }
    if (!scope.isGlobalAdmin && resolveUserSchoolId(user) !== scope.schoolId) {
      return res.status(403).json({
        error: "Acesso negado (Escopo Multi-Tenant): Voc\xEA n\xE3o pode alterar o status de usu\xE1rios de outra escola."
      });
    }
    user.status = user.status === "blocked" ? "active" : "blocked";
    repo.saveUser(user);
    res.json({ message: `Status alterado para ${user.status}`, user: sanitizeUser(user) });
  }
);
app.put(
  "/api/users/:id",
  requireAuth,
  requireWriteAccess,
  requireRole("ADMIN", "DIRETOR"),
  requireSchoolScope,
  (req, res) => {
    const scope = req.schoolScope;
    const { id } = req.params;
    const existing = repo.findUserById(id);
    if (!existing) {
      return res.status(404).json({ error: "Usu\xE1rio n\xE3o encontrado." });
    }
    const {
      name,
      email,
      role,
      schoolName,
      school_id,
      allowedTeams,
      specialty,
      phone,
      age,
      temporaryPassword,
      password,
      status,
      registration_number,
      googleEmail
    } = req.body;
    if (!scope.isGlobalAdmin) {
      if (resolveUserSchoolId(existing) !== scope.schoolId) {
        return res.status(403).json({
          error: "Acesso negado (Escopo Multi-Tenant): Diretores s\xF3 podem editar usu\xE1rios da pr\xF3pria escola."
        });
      }
      if (existing.id === "user-admin" || String(existing.role || "").toUpperCase() === "ADMIN") {
        return res.status(403).json({
          error: "Acesso negado (RBAC): Diretores n\xE3o podem alterar a conta do Administrador Global."
        });
      }
      if (role !== void 0 && String(role).trim().toUpperCase() === "ADMIN") {
        return res.status(403).json({
          error: "Acesso negado (RBAC): Diretores n\xE3o podem promover usu\xE1rios ao perfil ADMIN."
        });
      }
      if (school_id !== void 0 && school_id !== scope.schoolId) {
        return res.status(403).json({
          error: "Acesso negado (Escopo Multi-Tenant): Diretores n\xE3o podem transferir usu\xE1rios para outra escola."
        });
      }
      if (Array.isArray(allowedTeams) && allowedTeams.some((tid) => tid !== "*" && !scope.allowedClassIds.has(tid))) {
        return res.status(403).json({
          error: "Acesso negado (Escopo Multi-Tenant): Uma ou mais turmas em allowedTeams n\xE3o pertencem \xE0 sua escola."
        });
      }
    }
    const effectiveSchoolId = scope.isGlobalAdmin ? school_id !== void 0 ? school_id : existing.school_id : scope.schoolId;
    let resolvedSchoolName = schoolName || existing.schoolName;
    if (effectiveSchoolId && (!schoolName || schoolName === existing.schoolName)) {
      const org = repo.findOrganizationById(effectiveSchoolId);
      if (org) resolvedSchoolName = org.name;
    }
    const chosenPassword = password?.trim() || temporaryPassword?.trim();
    const updatedUser = repo.migrateUserRecord(
      {
        ...existing,
        name: name !== void 0 ? name : existing.name,
        email: email !== void 0 ? email.trim().toLowerCase() : existing.email,
        role: role !== void 0 ? role : existing.role,
        schoolName: resolvedSchoolName,
        school_id: effectiveSchoolId,
        allowedTeams: allowedTeams !== void 0 ? allowedTeams : existing.allowedTeams,
        specialty: specialty !== void 0 ? specialty : existing.specialty,
        phone: phone !== void 0 ? phone : existing.phone,
        age: age !== void 0 ? age ? Number(age) : void 0 : existing.age,
        password: chosenPassword || void 0,
        status: status !== void 0 ? status : existing.status,
        registration_number: registration_number !== void 0 ? registration_number : existing.registration_number,
        googleEmail: googleEmail !== void 0 ? googleEmail ? googleEmail.trim().toLowerCase() : void 0 : existing.googleEmail
      },
      existing
    );
    if (existing.studentId) {
      const existingStd = repo.findStudentById(existing.studentId);
      if (existingStd) {
        repo.saveStudent({
          ...existingStd,
          name: updatedUser.name,
          class_id: updatedUser.allowedTeams && updatedUser.allowedTeams[0] && updatedUser.allowedTeams[0] !== "*" ? updatedUser.allowedTeams[0] : existingStd.class_id,
          age: updatedUser.age || existingStd.age
        });
      }
    }
    repo.saveUser(updatedUser);
    res.json(sanitizeUser(updatedUser));
  }
);
app.delete(
  "/api/users/:id",
  requireAuth,
  requireWriteAccess,
  requireRole("ADMIN", "DIRETOR"),
  requireSchoolScope,
  (req, res) => {
    const scope = req.schoolScope;
    const { id } = req.params;
    const adminPassword = req.headers["x-admin-password"] || req.body?.adminPassword;
    const masterAdmin = repo.findMasterAdmin();
    if (!adminPassword || !verifyUserPassword(masterAdmin, adminPassword)) {
      return res.status(403).json({
        error: "Credenciais de Administrador inv\xE1lidas. Digite a senha do Administrador Master para autorizar a exclus\xE3o definitiva do cadastro."
      });
    }
    if (id === "user-admin" || masterAdmin && id === masterAdmin.id) {
      return res.status(400).json({
        error: "N\xE3o \xE9 permitido excluir o Administrador Master da plataforma."
      });
    }
    const targetUser = repo.findUserById(id);
    if (!targetUser) {
      return res.status(404).json({ error: "Usu\xE1rio n\xE3o encontrado." });
    }
    if (!scope.isGlobalAdmin) {
      if (resolveUserSchoolId(targetUser) !== scope.schoolId) {
        return res.status(403).json({
          error: "Acesso negado (Escopo Multi-Tenant): Voc\xEA n\xE3o pode excluir usu\xE1rios de outra escola."
        });
      }
      if (String(targetUser.role || "").toUpperCase() === "ADMIN") {
        return res.status(403).json({
          error: "Acesso negado (RBAC): Diretores n\xE3o podem excluir contas ADMIN."
        });
      }
    }
    const deletedUser = repo.deleteUser(id);
    if (!deletedUser) {
      return res.status(404).json({ error: "Usu\xE1rio n\xE3o encontrado." });
    }
    if (deletedUser.studentId) {
      repo.deleteStudent(deletedUser.studentId);
    }
    repo.appendAuditLog({
      actor_user_id: req.authUser.id,
      actor_role: String(req.authUser.role || ""),
      actor_email: req.authUser.email,
      school_id: deletedUser.school_id || resolveUserSchoolId(req.authUser),
      action: "USER_DELETED",
      resource_type: "user",
      resource_id: id,
      ip_address: getRequestIp(req),
      metadata: { deletedRole: deletedUser.role }
    });
    res.json({
      message: "Cadastro exclu\xEDdo com sucesso pelo Administrador.",
      id,
      deletedUser: sanitizeUser(deletedUser)
    });
  }
);
app.delete(
  "/api/students/:id",
  requireAuth,
  requireWriteAccess,
  requireRole("ADMIN", "DIRETOR", "COORDENADOR"),
  requireSchoolScope,
  (req, res) => {
    const { id } = req.params;
    const adminPassword = req.headers["x-admin-password"] || req.body?.adminPassword;
    const masterAdmin = repo.findMasterAdmin();
    if (!adminPassword || !verifyUserPassword(masterAdmin, adminPassword)) {
      return res.status(403).json({
        error: "Credenciais de Administrador inv\xE1lidas. Digite a senha do Administrador Master para autorizar a exclus\xE3o definitiva."
      });
    }
    const targetStudent = repo.findStudentById(id);
    if (!targetStudent) {
      return res.status(404).json({ error: "Estudante n\xE3o encontrado." });
    }
    if (req.schoolScope && !req.schoolScope.isGlobalAdmin && !req.schoolScope.allowedClassIds.has(targetStudent.class_id)) {
      return res.status(403).json({
        error: "Acesso negado (Escopo Multi-Tenant): Voc\xEA n\xE3o tem permiss\xE3o para excluir estudantes fora da sua escola ou das suas turmas autorizadas."
      });
    }
    const deletedStudent = repo.deleteStudent(id);
    repo.deleteUsersByStudentId(id);
    repo.appendAuditLog({
      actor_user_id: req.authUser.id,
      actor_role: String(req.authUser.role || ""),
      actor_email: req.authUser.email,
      school_id: req.schoolScope?.schoolId || resolveUserSchoolId(req.authUser),
      action: "STUDENT_DELETED",
      resource_type: "student",
      resource_id: id,
      ip_address: getRequestIp(req),
      metadata: { classId: targetStudent.class_id }
    });
    res.json({
      message: "Matr\xEDcula de estudante exclu\xEDda com sucesso pelo Administrador.",
      id,
      deletedStudent
    });
  }
);
function resolveCommentSchoolId(comment) {
  if (comment.school_id) return comment.school_id;
  const author = repo.findUserById(comment.user_id);
  if (author) return resolveUserSchoolId(author);
  return repo.getOrganizations()[0]?.id || "org-1";
}
app.get("/api/comments", requireAuth, requireSchoolScope, (req, res) => {
  const scope = req.schoolScope;
  const activityId = req.query.activity_id;
  const allComments = repo.getComments(activityId);
  const scopedComments = scope.isGlobalAdmin ? allComments : allComments.filter((c) => resolveCommentSchoolId(c) === scope.schoolId);
  res.json(scopedComments);
});
app.post(
  "/api/comments",
  requireAuth,
  requireWriteAccess,
  requireSchoolScope,
  (req, res) => {
    const scope = req.schoolScope;
    const { activity_id, user_id, user_name, user_role, user_avatar, content } = req.body;
    if (!content) {
      return res.status(400).json({ error: "Conte\xFAdo do coment\xE1rio \xE9 obrigat\xF3rio." });
    }
    const newComment = {
      id: `com-${Date.now()}`,
      activity_id: activity_id || "act-1",
      user_id: req.authUser?.id || user_id || "teacher-1",
      user_name: req.authUser?.name || user_name || "Educador ATIVA",
      user_role: req.authUser?.role || user_role || "PROFESSOR",
      user_avatar: req.authUser?.avatar || user_avatar || "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80",
      content,
      school_id: scope.isGlobalAdmin ? resolveUserSchoolId(req.authUser) : scope.schoolId,
      created_at: (/* @__PURE__ */ new Date()).toISOString()
    };
    repo.addComment(newComment);
    res.status(201).json(newComment);
  }
);
app.delete(
  "/api/comments/:id",
  requireAuth,
  requireWriteAccess,
  requireRole("ADMIN", "DIRETOR", "COORDENADOR"),
  requireSchoolScope,
  (req, res) => {
    const scope = req.schoolScope;
    const { id } = req.params;
    const existingComment = repo.getComments().find((c) => c.id === id);
    if (!existingComment) {
      return res.status(404).json({ error: "Coment\xE1rio n\xE3o encontrado." });
    }
    if (!scope.isGlobalAdmin && resolveCommentSchoolId(existingComment) !== scope.schoolId) {
      return res.status(403).json({
        error: "Acesso negado (Escopo Multi-Tenant): Voc\xEA n\xE3o possui permiss\xE3o para excluir coment\xE1rios de outra escola."
      });
    }
    const deleted = repo.deleteComment(id);
    if (!deleted) {
      return res.status(404).json({ error: "Coment\xE1rio n\xE3o encontrado." });
    }
    res.json({ message: "Coment\xE1rio exclu\xEDdo com sucesso.", deleted });
  }
);
app.get("/api/classes", requireAuth, requireSchoolScope, (req, res) => {
  const scope = req.schoolScope;
  const teacherIdQuery = req.query.teacher_id;
  const allClasses = repo.getClasses();
  let scopedClasses = scope.isGlobalAdmin ? [...allClasses] : allClasses.filter((c) => scope.allowedClassIds.has(c.id));
  if (teacherIdQuery && scope.isGlobalAdmin) {
    scopedClasses = scopedClasses.filter((c) => c.teacher_id === teacherIdQuery);
  }
  res.json(scopedClasses);
});
app.post(
  "/api/classes",
  requireAuth,
  requireWriteAccess,
  requireSchoolScope,
  (req, res) => {
    const scope = req.schoolScope;
    const { name, grade_level, shift, academic_year, school_id, school_name } = req.body;
    const teacherId = req.authUser.id;
    if (!scope.isGlobalAdmin && school_id && school_id !== scope.schoolId) {
      return res.status(403).json({
        error: "Acesso negado (Escopo Multi-Tenant): Voc\xEA n\xE3o possui permiss\xE3o para criar turmas em outra unidade escolar."
      });
    }
    const defaultOrg = repo.getOrganizations()[0];
    const effectiveSchoolId = scope.isGlobalAdmin ? school_id || defaultOrg?.id || "org-1" : scope.schoolId;
    let resolvedSchoolName = school_name;
    const org = repo.findOrganizationById(effectiveSchoolId);
    if (org) {
      resolvedSchoolName = org.name;
    } else if (!resolvedSchoolName) {
      resolvedSchoolName = defaultOrg?.name || "Escola Municipal de Tempo Integral Futuro Ativo";
    }
    const newClass = {
      id: `class-${Date.now()}`,
      name: name || "Nova Turma ATIVA",
      teacher_id: teacherId,
      grade_level: grade_level || "1\xBA e 2\xBA Ano (Fundamental I)",
      shift: shift || "Matutino",
      academic_year: academic_year ? Number(academic_year) : 2026,
      school_id: effectiveSchoolId,
      school_name: resolvedSchoolName
    };
    repo.saveClass(newClass);
    if (req.authUser && Array.isArray(req.authUser.allowedTeams) && !req.authUser.allowedTeams.includes("*")) {
      req.authUser.allowedTeams.push(newClass.id);
      repo.saveUser(req.authUser);
    }
    res.status(201).json(newClass);
  }
);
app.get("/api/students", requireAuth, requireSchoolScope, (req, res) => {
  const scope = req.schoolScope;
  const classId = req.query.class_id;
  if (classId && !scope.isGlobalAdmin && !scope.allowedClassIds.has(classId)) {
    return res.status(403).json({
      error: "Acesso negado (Escopo Multi-Tenant): Voc\xEA n\xE3o possui permiss\xE3o para consultar estudantes desta turma ou escola."
    });
  }
  const allStudents = repo.getStudents();
  let scopedStudents = scope.isGlobalAdmin ? [...allStudents] : allStudents.filter((s) => scope.allowedClassIds.has(s.class_id));
  if (classId) {
    scopedStudents = scopedStudents.filter((s) => s.class_id === classId);
  }
  res.json(scopedStudents);
});
app.post(
  "/api/students",
  requireAuth,
  requireWriteAccess,
  requireSchoolScope,
  (req, res) => {
    const scope = req.schoolScope;
    const { name, class_id, current_level, registration_number, birth_date, age } = req.body;
    const targetClassId = class_id || Array.from(scope.allowedClassIds)[0] || repo.getClasses()[0]?.id;
    if (!scope.isGlobalAdmin && (!targetClassId || !scope.allowedClassIds.has(targetClassId))) {
      return res.status(403).json({
        error: "Acesso negado (Escopo Multi-Tenant): Voc\xEA n\xE3o pode matricular estudantes em uma turma fora da sua escola ou fora de suas turmas autorizadas."
      });
    }
    const newStudent = {
      id: `std-${Date.now()}`,
      name: name || "Novo Estudante",
      class_id: targetClassId,
      current_level: current_level || "Desbravador",
      avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80",
      registration_number: registration_number || `2026-${Math.floor(100 + Math.random() * 900)}`,
      birth_date: birth_date || "2018-05-10",
      age: age || 8,
      last_assessment_score: 80,
      mastered_skills: ["L1", "MA1"]
    };
    repo.saveStudent(newStudent);
    res.status(201).json(newStudent);
  }
);
app.put(
  "/api/students/:id",
  requireAuth,
  requireWriteAccess,
  requireSchoolScope,
  (req, res) => {
    const scope = req.schoolScope;
    const { id } = req.params;
    const existingStudent = repo.findStudentById(id);
    if (!existingStudent) {
      return res.status(404).json({ error: "Estudante n\xE3o encontrado." });
    }
    const nextClassId = req.body.class_id || existingStudent.class_id;
    if (!scope.isGlobalAdmin && (!scope.allowedClassIds.has(existingStudent.class_id) || !scope.allowedClassIds.has(nextClassId))) {
      return res.status(403).json({
        error: "Acesso negado (Escopo Multi-Tenant): Voc\xEA n\xE3o possui permiss\xE3o para alterar dados de estudantes fora da sua escola ou das suas turmas autorizadas."
      });
    }
    const normalizedMastered = Array.isArray(req.body.mastered_skills) ? Array.from(
      new Set(req.body.mastered_skills.map((sk) => normalizeSkillCode(sk)).filter(Boolean))
    ) : existingStudent.mastered_skills;
    const updated = repo.saveStudent({
      ...existingStudent,
      ...req.body,
      mastered_skills: normalizedMastered,
      id
    });
    res.json(updated);
  }
);
app.get("/api/attendance", requireAuth, requireSchoolScope, (req, res) => {
  const scope = req.schoolScope;
  const { class_id, date } = req.query;
  if (class_id && !scope.isGlobalAdmin && !scope.allowedClassIds.has(String(class_id))) {
    return res.status(403).json({
      error: "Acesso negado (Escopo Multi-Tenant): Turma fora do escopo autorizado."
    });
  }
  const allAttendance = repo.getAttendance();
  let records = scope.isGlobalAdmin ? [...allAttendance] : allAttendance.filter((r) => scope.allowedClassIds.has(r.class_id));
  if (class_id) {
    records = records.filter((r) => r.class_id === class_id);
  }
  if (date) {
    records = records.filter((r) => r.date === date);
  }
  res.json(records);
});
app.post(
  "/api/attendance",
  requireAuth,
  requireWriteAccess,
  requireSchoolScope,
  (req, res) => {
    const scope = req.schoolScope;
    const { class_id, date, present_student_ids, notes } = req.body;
    const teacherId = req.authUser.id;
    if (!scope.isGlobalAdmin && !scope.allowedClassIds.has(class_id)) {
      return res.status(403).json({
        error: "Acesso negado (Escopo Multi-Tenant): Voc\xEA n\xE3o pode registrar frequ\xEAncia para uma turma fora do seu escopo."
      });
    }
    const existing = repo.getAttendance().find((r) => r.class_id === class_id && r.date === date);
    const record = {
      id: existing ? existing.id : `att-${Date.now()}`,
      class_id,
      date: date || (/* @__PURE__ */ new Date()).toISOString().split("T")[0],
      present_student_ids: present_student_ids || [],
      notes: notes || "",
      recorded_by: teacherId
    };
    repo.saveAttendance(record);
    res.json(record);
  }
);
app.get("/api/portfolio", requireAuth, requireSchoolScope, (req, res) => {
  const scope = req.schoolScope;
  const studentId = req.query.student_id;
  let items = repo.getPortfolio().map((item) => {
    const student = repo.findStudentById(item.student_id);
    const teacher = repo.findUserById(item.teacher?.id || "teacher-1");
    return {
      ...item,
      student,
      teacher: teacher ? { id: teacher.id, name: teacher.name, avatar: teacher.avatar } : void 0
    };
  }).filter((item) => {
    if (scope.isGlobalAdmin) return true;
    if (!item.student) return false;
    return scope.allowedClassIds.has(item.student.class_id);
  });
  if (studentId) {
    items = items.filter((it) => it.student_id === studentId);
  }
  res.json(items);
});
app.post(
  "/api/portfolio",
  requireAuth,
  requireWriteAccess,
  requireSchoolScope,
  (req, res) => {
    const scope = req.schoolScope;
    const { student_id, title, description, pedagogical_opinion, media_url, media_type, tags } = req.body;
    const teacherId = req.authUser.id;
    const teacher = repo.findUserById(teacherId);
    const student = repo.findStudentById(student_id);
    if (!student) {
      return res.status(404).json({ error: "Estudante n\xE3o encontrado." });
    }
    if (!scope.isGlobalAdmin && !scope.allowedClassIds.has(student.class_id)) {
      return res.status(403).json({
        error: "Acesso negado (Escopo Multi-Tenant): Voc\xEA n\xE3o pode registrar portf\xF3lio para um estudante fora das suas turmas autorizadas."
      });
    }
    const newItem = {
      id: `port-${Date.now()}`,
      student_id,
      student,
      title: title || "Registro de Atividade Pr\xE1tica",
      description: description || "",
      pedagogical_opinion: pedagogical_opinion || "O estudante demonstrou evolu\xE7\xE3o satisfat\xF3ria na atividade e autonomia na resolu\xE7\xE3o do desafio.",
      media_url: media_url || "https://images.unsplash.com/photo-1509062522246-3755977927d7?w=700&auto=format&fit=crop&q=80",
      media_type: media_type || "image",
      date: (/* @__PURE__ */ new Date()).toISOString().split("T")[0],
      teacher: teacher ? { id: teacher.id, name: teacher.name, avatar: teacher.avatar } : void 0,
      tags: tags || ["Atividade Pr\xE1tica", "ZDP"]
    };
    repo.addPortfolioItem(newItem);
    res.status(201).json(newItem);
  }
);
app.get("/api/mapa-assessments", requireAuth, requireSchoolScope, (req, res) => {
  const scope = req.schoolScope;
  const classId = req.query.class_id;
  if (classId && !scope.isGlobalAdmin && !scope.allowedClassIds.has(classId)) {
    return res.status(403).json({
      error: "Acesso negado (Escopo Multi-Tenant): Voc\xEA n\xE3o possui permiss\xE3o para consultar avalia\xE7\xF5es MAPA desta turma."
    });
  }
  const allAssessments = repo.getAssessments();
  let scopedAssessments = scope.isGlobalAdmin ? [...allAssessments] : allAssessments.filter((a) => scope.allowedClassIds.has(a.class_id));
  if (classId) {
    scopedAssessments = scopedAssessments.filter((a) => a.class_id === classId);
  }
  res.json(scopedAssessments);
});
app.post(
  "/api/mapa-assessments",
  requireAuth,
  requireWriteAccess,
  requireSchoolScope,
  (req, res) => {
    const scope = req.schoolScope;
    const teacherId = req.authUser.id;
    const parsed = MapaAssessmentWriteSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues.map((i) => i.message).join(" "),
        issues: parsed.error.issues
      });
    }
    const payload = parsed.data;
    if (!scope.isGlobalAdmin && !scope.allowedClassIds.has(payload.class_id)) {
      return res.status(403).json({
        error: "Acesso negado (Escopo Multi-Tenant): Voc\xEA n\xE3o possui permiss\xE3o para agendar avalia\xE7\xF5es MAPA para uma turma fora da sua escola ou fora do seu allowedTeams."
      });
    }
    if (!scope.isGlobalAdmin && (payload.target_type === "student" || payload.target_type === "group") && payload.target_ids.length > 0) {
      const hasUnauthorizedStudent = payload.target_ids.some((sid) => {
        const std = repo.findStudentById(sid);
        return !std || !scope.allowedClassIds.has(std.class_id);
      });
      if (hasUnauthorizedStudent) {
        return res.status(403).json({
          error: "Acesso negado (Escopo Multi-Tenant): Um ou mais estudantes selecionados n\xE3o pertencem \xE0s suas turmas autorizadas."
        });
      }
    }
    const newAssessment = {
      id: `mapa-${Date.now()}`,
      title: payload.title,
      class_id: payload.class_id,
      teacher_id: teacherId,
      target_type: payload.target_type,
      target_ids: payload.target_ids,
      track: payload.track,
      skill_codes: Array.from(new Set(payload.skill_codes)),
      status: "Agendado",
      scheduled_date: payload.scheduled_date || (/* @__PURE__ */ new Date()).toISOString().split("T")[0],
      notes: payload.notes
    };
    repo.saveAssessment(newAssessment, { prepend: true });
    res.status(201).json(newAssessment);
  }
);
app.post(
  "/api/mapa-results",
  requireAuth,
  requireWriteAccess,
  requireSchoolScope,
  (req, res) => {
    const scope = req.schoolScope;
    const parsed = MapaResultWriteSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues.map((i) => i.message).join(" "),
        issues: parsed.error.issues
      });
    }
    const { assessment_id, student_id, score, mastered_skills, teacher_notes } = parsed.data;
    const currentStudent = repo.findStudentById(student_id);
    if (!currentStudent) {
      return res.status(404).json({ error: "Estudante n\xE3o encontrado." });
    }
    if (!scope.isGlobalAdmin && !scope.allowedClassIds.has(currentStudent.class_id)) {
      return res.status(403).json({
        error: "Acesso negado (Escopo Multi-Tenant): Voc\xEA n\xE3o possui permiss\xE3o para registrar resultados MAPA para estudantes fora das suas turmas autorizadas."
      });
    }
    if (assessment_id) {
      const targetAssessment = repo.findAssessmentById(assessment_id);
      if (targetAssessment && !scope.isGlobalAdmin && !scope.allowedClassIds.has(targetAssessment.class_id)) {
        return res.status(403).json({
          error: "Acesso negado (Escopo Multi-Tenant): A avalia\xE7\xE3o MAPA informada pertence a uma turma fora do seu escopo."
        });
      }
    }
    const previousLevel = currentStudent.current_level;
    const updatedMastered = Array.from(
      /* @__PURE__ */ new Set([
        ...(currentStudent.mastered_skills || []).map((sk) => normalizeSkillCode(sk)),
        ...mastered_skills
      ])
    ).filter(Boolean);
    let newLevel = previousLevel;
    if (updatedMastered.length >= 10 && previousLevel === "Desbravador") {
      newLevel = "Mochileiro";
    } else if (updatedMastered.length >= 14 && previousLevel === "Mochileiro") {
      newLevel = "Navegador";
    } else if (updatedMastered.length >= 18 && previousLevel === "Navegador") {
      newLevel = "Mergulhador";
    }
    const newResult = {
      id: `res-${Date.now()}`,
      assessment_id,
      student_id,
      score,
      mastered_skills,
      previous_level: previousLevel,
      new_recommended_level: newLevel,
      teacher_notes,
      evaluation_date: (/* @__PURE__ */ new Date()).toISOString().split("T")[0]
    };
    repo.addResult(newResult);
    if (assessment_id) {
      const ass = repo.findAssessmentById(assessment_id);
      if (ass) {
        ass.status = "Aplicado";
        ass.applied_at = (/* @__PURE__ */ new Date()).toISOString();
        repo.saveAssessment(ass);
      }
    }
    const updatedStudent = repo.saveStudent({
      ...currentStudent,
      mastered_skills: updatedMastered,
      current_level: newLevel,
      last_assessment_score: newResult.score
    });
    res.json({ result: newResult, student: updatedStudent });
  }
);
app.get("/api/mapa-results", requireAuth, requireSchoolScope, (req, res) => {
  const scope = req.schoolScope;
  const studentId = req.query.student_id;
  if (studentId && !scope.isGlobalAdmin) {
    const targetStudent = repo.findStudentById(studentId);
    if (!targetStudent || !scope.allowedClassIds.has(targetStudent.class_id)) {
      return res.status(403).json({
        error: "Acesso negado (Escopo Multi-Tenant): Voc\xEA n\xE3o possui permiss\xE3o para consultar resultados deste estudante."
      });
    }
  }
  let scopedResults = repo.getResults().filter((r) => {
    if (scope.isGlobalAdmin) return true;
    const std = repo.findStudentById(r.student_id);
    return Boolean(std && scope.allowedClassIds.has(std.class_id));
  });
  if (studentId) {
    scopedResults = scopedResults.filter((r) => r.student_id === studentId);
  }
  res.json(scopedResults);
});
app.get("/api/planner/recommend", requireAuth, requireSchoolScope, (req, res) => {
  const scope = req.schoolScope;
  const studentsParam = req.query.students;
  const skillCode = normalizeSkillCode(req.query.skill || "L2") || "L2";
  const studentIds = studentsParam ? studentsParam.split(",") : [];
  const targetedStudents = repo.getStudents().filter(
    (s) => studentIds.includes(s.id) && (scope.isGlobalAdmin || scope.allowedClassIds.has(s.class_id))
  );
  let matchedActivity = dbActivities.find(
    (a) => a.skill_code === skillCode || a.target_skill_code === skillCode
  );
  if (!matchedActivity) {
    matchedActivity = dbActivities[0];
  }
  const studentsAnalyzed = targetedStudents.map((std) => {
    const hasMastered = (std.mastered_skills || []).includes(skillCode);
    return {
      studentId: std.id,
      studentName: std.name,
      currentLevel: std.current_level,
      levelDistance: hasMastered ? 0 : 1,
      differentiationTip: hasMastered ? `${std.name} j\xE1 domina a habilidade ${skillCode}. Oriente-o a atuar como monitor parceiro do colega.` : `${std.name} est\xE1 em fase de ZDP ativa. Forne\xE7a suporte de media\xE7\xE3o e materiais concretos manipulativos.`
    };
  });
  res.json({
    activity: matchedActivity,
    recommended_activity: matchedActivity,
    studentsAnalyzed,
    vysgotskySummary: {
      actualDevelopmentLevel: "N\xEDvel Real: Resolu\xE7\xE3o com apoio e decodifica\xE7\xE3o estruturada.",
      proximalTargetLevel: `Zona de Desenvolvimento Proximal (ZDP): Consolida\xE7\xE3o da compet\xEAncia ${skillCode}.`,
      scaffoldingAdvice: "Trabalhar com duplas produtivas heterog\xEAneas e alternar momentos de explora\xE7\xE3o concreta com s\xEDntese reflexiva."
    }
  });
});
app.post(
  "/api/planner/generate-ai",
  requireAuth,
  requireWriteAccess,
  requireSchoolScope,
  async (req, res) => {
    try {
      const scope = req.schoolScope;
      const { prompt, skill_code, target_students } = req.body;
      const normalizedSkill = normalizeSkillCode(skill_code || "L2") || "L2";
      const competency = ATIVA_COMPETENCY_TREE.find((c) => c.code === normalizedSkill) || ATIVA_COMPETENCY_TREE[1];
      const rawStudentIds = Array.isArray(target_students) ? target_students.map((s) => typeof s === "string" ? s : s?.id).filter(Boolean) : [];
      const allStudents = repo.getStudents();
      const resolvedStudents = allStudents.filter(
        (s) => rawStudentIds.includes(s.id) && (scope.isGlobalAdmin || scope.allowedClassIds.has(s.class_id))
      );
      const aiSafe = anonymizeForAI({
        students: resolvedStudents,
        skillCodes: [competency.code],
        zdpLevels: [competency.level],
        track: competency.track,
        studentCount: resolvedStudents.length || rawStudentIds.length || 1,
        prompt: prompt || "Atividade l\xFAdica e cooperativa com foco em inclus\xE3o",
        knownStudentNames: allStudents.map((s) => s.name)
      });
      const systemInstruction = `Voc\xEA \xE9 o Assistente Pedag\xF3gico S\xEAnior da Plataforma ATIVA, fundamentado na Teoria Hist\xF3rico-Cultural de Lev Vygotsky, na BNCC e no ODS 4 da ONU (Educa\xE7\xE3o de Qualidade).
Sua miss\xE3o \xE9 gerar um plano de aula pr\xE1tico, estruturado estritamente nos 4 Momentos da Metodologia ATIVA:
1. Prepara\xE7\xE3o (espa\xE7o e materiais)
2. Primeiro Momento (10-15 min: acolhimento, engajamento e desafio disparador)
3. Segundo Momento (30 min: laborat\xF3rio pr\xE1tico com materiais manipulativos em duplas/grupos)
4. Revis\xE3o/Sistematiza\xE7\xE3o (15 min: consolida\xE7\xE3o, reflex\xE3o e registro formativo)
Al\xE9m disso, forne\xE7a estrat\xE9gias claras de Diferencia\xE7\xE3o de Instru\xE7\xE3o (Apoio / Scaffolding para quem ainda n\xE3o domina e Desafio para quem j\xE1 domina).
Responda EXCLUSIVAMENTE em formato JSON compat\xEDvel com o schema de Activity.`;
      const userPrompt = `Gere uma atividade inovadora para a compet\xEAncia ${aiSafe.competencyCodes[0]}: "${competency.name}" (${competency.description}).
Contexto Anonimizado (LGPD Art. 14): ${aiSafe.pedagogicalPromptContext}.
Instru\xE7\xF5es adicionais do professor: ${aiSafe.sanitizedPrompt || "Atividade l\xFAdica e cooperativa com foco em inclus\xE3o"}.`;
      let fallbackReason = "";
      if (process.env.GEMINI_API_KEY) {
        try {
          const response = await ai.models.generateContent({
            model: "gemini-2.5-flash",
            contents: userPrompt,
            config: {
              systemInstruction,
              responseMimeType: "application/json",
              temperature: 0.7
            }
          });
          const responseText = response.text || "{}";
          const parsed = JSON.parse(responseText);
          const createdActivity = {
            id: `act-ai-${Date.now()}`,
            skill_code: competency.code,
            target_skill_code: competency.code,
            skill_name: competency.name,
            description: parsed.description || competency.description,
            activity_name: parsed.activity_name || `Oficina Pr\xE1tica de ${competency.name}`,
            title: parsed.activity_name || `Oficina Pr\xE1tica de ${competency.name}`,
            track: competency.track,
            required_level: competency.level,
            duration_minutes: parsed.duration_minutes || 45,
            age_group: parsed.age_group || aiSafe.approximateAgeRange,
            suggested_group_size: parsed.suggested_group_size || "Duplas colaborativas",
            materials: parsed.materials || ["Papel sulfite", "Cart\xF5es ilustrados", "L\xE1pis colorido"],
            character_mascot: "Guima",
            created_by_ai: true,
            usedFallback: false,
            full_guide: {
              preparation: parsed.full_guide?.preparation || "Preparar materiais e organizar as mesas em ilhas.",
              first_moment: parsed.full_guide?.first_moment || "Apresentar a hist\xF3ria disparadora e conectar com a vida di\xE1ria dos alunos.",
              second_moment: parsed.full_guide?.second_moment || "Pr\xE1tica colaborativa em duplas com media\xE7\xE3o do professor.",
              review: parsed.full_guide?.review || "Roda de partilha e s\xEDntese coletiva no quadro."
            },
            differentiation: {
              support: parsed.differentiation?.support || "Fornecer apoio com pistas visuais e contagem assistida.",
              challenge: parsed.differentiation?.challenge || "Propor que criem uma nova varia\xE7\xE3o do desafio."
            }
          };
          dbActivities.unshift(createdActivity);
          return res.json(createdActivity);
        } catch (aiErr) {
          console.warn("[Gemini AI /api/planner/generate-ai] Falha na chamada ao Gemini, retornando fallback expl\xEDcito:", aiErr);
          fallbackReason = aiErr?.message || "Falha na comunica\xE7\xE3o com o modelo Gemini 2.5 Flash";
        }
      } else {
        fallbackReason = "GEMINI_API_KEY n\xE3o configurada no ambiente do servidor";
      }
      const fallbackActivity = {
        id: `act-fallback-${Date.now()}`,
        skill_code: competency.code,
        target_skill_code: competency.code,
        skill_name: competency.name,
        description: `Atividade pr\xE1tica adaptada para ${competency.name}.`,
        activity_name: `Laborat\xF3rio Ativo: ${competency.name}`,
        title: `Laborat\xF3rio Ativo: ${competency.name}`,
        track: competency.track,
        required_level: competency.level,
        duration_minutes: 45,
        age_group: aiSafe.approximateAgeRange,
        suggested_group_size: "Duplas ou quartetos",
        materials: ["Cartelas coloridas", "Material concreto", "Fichas de registro"],
        character_mascot: "Ali",
        created_by_ai: false,
        usedFallback: true,
        fallbackReason,
        full_guide: {
          preparation: "Dispor as mesas em formato circular para estimular a coopera\xE7\xE3o social.",
          first_moment: "Roda de sensibiliza\xE7\xE3o com o mascote mediador para levantar hip\xF3teses pr\xE9vias.",
          second_moment: "Desafio em pares com media\xE7\xE3o ajustada \xE0 Zona de Desenvolvimento Proximal.",
          review: "Sistematiza\xE7\xE3o dos aprendizados e registro fotogr\xE1fico no portf\xF3lio escolar."
        },
        differentiation: {
          support: "Reduzir a quantidade de vari\xE1veis simult\xE2neas e fornecer andaime dial\xF3gico.",
          challenge: "Estimular a tutoria entre pares e a formula\xE7\xE3o de problemas correlatos."
        }
      };
      dbActivities.unshift(fallbackActivity);
      return res.json(fallbackActivity);
    } catch (err) {
      console.error("Erro no endpoint generate-ai:", err);
      res.status(500).json({ error: "Erro ao gerar atividade.", details: err.message });
    }
  }
);
app.post(
  "/api/planner/save-activity",
  requireAuth,
  requireWriteAccess,
  (req, res) => {
    const activity = {
      ...req.body,
      skill_code: req.body.skill_code ? normalizeSkillCode(req.body.skill_code) : req.body.skill_code
    };
    const existingIdx = dbActivities.findIndex((a) => a.id === activity.id);
    if (existingIdx >= 0) {
      dbActivities[existingIdx] = activity;
    } else {
      dbActivities.unshift(activity);
    }
    res.json(activity);
  }
);
app.get("/api/activities", (_req, res) => {
  res.json(dbActivities);
});
function isValidExternalLink2(link) {
  if (!link || typeof link !== "string") return false;
  const trimmed = link.trim();
  if (!trimmed || trimmed.toLowerCase() === "null" || trimmed.toLowerCase() === "undefined" || trimmed.toLowerCase() === "n/a" || trimmed.toLowerCase() === "sem link" || trimmed.toLowerCase() === "nenhum" || trimmed.toLowerCase() === "-" || trimmed === "#" || trimmed.toLowerCase().includes("ativa.educacao.gov.br") || trimmed.toLowerCase().includes("localhost") || trimmed.toLowerCase().includes("example.com")) {
    return false;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return /^https?:\/\/[^\s]+$/i.test(trimmed);
  }
}
var cachedTrackBanks = /* @__PURE__ */ new Map();
var cachedCompetencyDict = /* @__PURE__ */ new Map();
var cachedCompetencyList = [];
function loadCompetencyDictionary() {
  if (cachedCompetencyList.length > 0) {
    return { dict: cachedCompetencyDict, list: cachedCompetencyList };
  }
  try {
    const compCandidates = [
      path3.join(__dirname3, "data", "banco_de_competencia.json"),
      path3.join(__dirname3, "banco_de_competencia.json"),
      path3.join(__dirname3, "public", "data", "banco_de_competencia.json"),
      path3.join(__dirname3, "data", "banco_de_compet\xEAncia.json")
    ];
    let rawComp = "[]";
    for (const p of compCandidates) {
      if (fs3.existsSync(p)) {
        rawComp = fs3.readFileSync(p, "utf8");
        break;
      }
    }
    const rawCompItems = JSON.parse(rawComp);
    const sanitized = sanitizeCompetencyCatalog(rawCompItems, { logReport: true });
    cachedCompetencyDict.clear();
    cachedCompetencyList = sanitized.catalog;
    for (const entry of sanitized.catalog) {
      cachedCompetencyDict.set(entry.code, entry);
      cachedCompetencyDict.set(entry.normalizedCode, entry);
      for (const alias of entry.aliases || []) {
        if (!cachedCompetencyDict.has(alias)) {
          cachedCompetencyDict.set(alias, entry);
        }
      }
    }
  } catch (err) {
    console.error("[loadCompetencyDictionary] Erro ao carregar banco_de_competencia.json:", err);
  }
  return { dict: cachedCompetencyDict, list: cachedCompetencyList };
}
var cachedAcolhimento = null;
function getAcolhimentoActivitiesLazy() {
  if (cachedAcolhimento && cachedAcolhimento.length > 0) return cachedAcolhimento;
  const candidatePaths = [
    path3.join(__dirname3, "data", "banco_atividades_acolhimento_momento1.json"),
    path3.join(__dirname3, "banco_atividades_acolhimento_momento1.json"),
    path3.join(__dirname3, "public", "data", "banco_atividades_acolhimento_momento1.json"),
    path3.join(process.cwd(), "data", "banco_atividades_acolhimento_momento1.json"),
    path3.join(process.cwd(), "public", "data", "banco_atividades_acolhimento_momento1.json")
  ];
  let raw = "[]";
  for (const p of candidatePaths) {
    if (fs3.existsSync(p)) {
      raw = fs3.readFileSync(p, "utf8");
      break;
    }
  }
  try {
    const rawItems = JSON.parse(raw);
    cachedAcolhimento = sanitizeAcolhimentoBank(rawItems);
    console.log(`[Lazy Loading] Banco de Acolhimento Momento 1 carregado sob demanda (estrutura intacta): ${cachedAcolhimento.length} rituais de acolhimento.`);
    return cachedAcolhimento;
  } catch (e) {
    console.error("[Lazy Loading] Erro ao carregar acolhimento momento 1:", e);
    return [];
  }
}
function getTrackActivitiesLazy(track) {
  const cleanTrack = String(track || "").trim();
  if (cleanTrack === "Linguagens" || cleanTrack === "L\xEDngua Portuguesa" || cleanTrack === "Portugu\xEAs") {
    if (cachedTrackBanks.has("Linguagens")) {
      return cachedTrackBanks.get("Linguagens");
    }
    const leitura = getTrackActivitiesLazy("Leitura");
    const escrita = getTrackActivitiesLazy("Reda\xE7\xE3o");
    const combined = [...leitura, ...escrita];
    cachedTrackBanks.set("Linguagens", combined);
    console.log(`[Lazy Loading] Roteamento bifurcado de Linguagens: ${leitura.length} Leitura + ${escrita.length} Escrita = ${combined.length} total.`);
    return combined;
  }
  if (cleanTrack && cachedTrackBanks.has(cleanTrack)) {
    return cachedTrackBanks.get(cleanTrack);
  }
  const fileMap = {
    "Matem\xE1tica": "banco_atividades_matematica.json",
    "Habilidades para a Vida": "banco_atividades_habilidades.json",
    "Leitura": "banco_atividades_leitura.json",
    "Reda\xE7\xE3o": "banco_atividades_escrita.json",
    "Escrita": "banco_atividades_escrita.json",
    "Ingl\xEAs": "banco_atividades_ingles.json",
    "Descoberta": "banco_atividades_descoberta.json"
  };
  const targetFilename = cleanTrack ? fileMap[cleanTrack] : null;
  if (targetFilename) {
    const candidatePaths = [
      path3.join(__dirname3, "data", targetFilename),
      path3.join(__dirname3, targetFilename),
      path3.join(__dirname3, "public", "data", targetFilename)
    ];
    let raw = "[]";
    for (const p of candidatePaths) {
      if (fs3.existsSync(p)) {
        raw = fs3.readFileSync(p, "utf8");
        break;
      }
    }
    try {
      const parsedRaw = JSON.parse(raw);
      if (cleanTrack === "Descoberta") {
        const sanitizedDesc = sanitizeDescobertaBank(parsedRaw);
        const items2 = sanitizedDesc.items;
        cachedTrackBanks.set(cleanTrack, items2);
        console.log(
          `[Lazy Loading] Trilha "Descoberta" carregada e saneada sob demanda: ${items2.length} itens (${sanitizedDesc.repairedCount} Momento 2 corrigidos).`
        );
        return items2;
      }
      const sanitizedTrack = sanitizeTrackActivityBank(parsedRaw, cleanTrack);
      const items = sanitizedTrack.items;
      cachedTrackBanks.set(cleanTrack, items);
      console.log(
        `[Lazy Loading] Trilha "${cleanTrack}" carregada e saneada sob demanda: ${sanitizedTrack.rawRowCount} linhas -> ${items.length} atividades \xFAnicas (-${sanitizedTrack.mergedDuplicatesCount} duplicatas agrupadas).`
      );
      return items;
    } catch (e) {
      console.error(`[Lazy Loading] Erro ao carregar arquivo da trilha ${cleanTrack}:`, e);
      cachedTrackBanks.set(cleanTrack, []);
      return [];
    }
  }
  if (cachedTrackBanks.has("ALL")) {
    return cachedTrackBanks.get("ALL");
  }
  const candidateAllPaths = [
    path3.join(__dirname3, "data", "banco_de_atividades.json"),
    path3.join(__dirname3, "banco_de_atividades.json"),
    path3.join(__dirname3, "public", "data", "banco_de_atividades.json")
  ];
  let rawAll = "[]";
  for (const p of candidateAllPaths) {
    if (fs3.existsSync(p)) {
      rawAll = fs3.readFileSync(p, "utf8");
      break;
    }
  }
  try {
    const allRaw = JSON.parse(rawAll);
    if (allRaw.length > 0) {
      const sanitizedAll = sanitizeTrackActivityBank(allRaw);
      const items = sanitizedAll.items;
      cachedTrackBanks.set("ALL", items);
      return items;
    }
    return [];
  } catch {
    return [];
  }
}
function getBankData() {
  const { dict, list } = loadCompetencyDictionary();
  const bank = getTrackActivitiesLazy();
  return { bank, dict, list };
}
var handleActivitySearch = (req, res) => {
  const queryParams = req.method === "POST" ? req.body : req.query;
  const track = queryParams.track || "";
  const momentParam = Number(queryParams.moment) || 3;
  const maxDuration = Number(queryParams.max_duration || queryParams.maxDuration) || 90;
  const searchQuery = String(queryParams.query || queryParams.searchQuery || "").trim().toLowerCase();
  const page = Math.max(1, Number(queryParams.page) || 1);
  const limit = Math.max(1, Math.min(50, Number(queryParams.limit) || 12));
  if (momentParam === 1) {
    const acolhimentoList = getAcolhimentoActivitiesLazy();
    let filteredAcolhimento = acolhimentoList;
    if (searchQuery) {
      filteredAcolhimento = acolhimentoList.filter(
        (a) => (a["Nome da Atividade"] || a.Nome_da_Atividade || a.name || "").toLowerCase().includes(searchQuery) || (a["RECEP\xC7\xC3O E CONEX\xC3O NA PORTA"] || "").toLowerCase().includes(searchQuery) || (a["CHAMADA CRIATIVA"] || "").toLowerCase().includes(searchQuery) || (a["ROTEIRO DA ATIVIDADE DE MINDFULNESS"] || "").toLowerCase().includes(searchQuery) || (a["Prepara\xE7\xE3o pr\xE9via"] || "").toLowerCase().includes(searchQuery)
      );
    }
    const total2 = filteredAcolhimento.length;
    const totalPages2 = Math.ceil(total2 / limit) || 1;
    const startIndex2 = (page - 1) * limit;
    const paginatedItems = filteredAcolhimento.slice(startIndex2, startIndex2 + limit);
    return res.json({
      items: paginatedItems,
      total: total2,
      page,
      limit,
      totalPages: totalPages2,
      hasMore: page < totalPages2,
      criteria: {
        track: track || "Acolhimento",
        moment: 1,
        source_file: "banco_atividades_acolhimento_momento1.json"
      }
    });
  }
  if (track === "Descoberta") {
    const subjectParam = String(
      queryParams.subject || queryParams.theme || queryParams.assunto_principal || queryParams.assuntoPrincipal || ""
    ).trim();
    const descobertaBank = getTrackActivitiesLazy("Descoberta");
    let filteredDescoberta = descobertaBank;
    if (subjectParam && subjectParam.toLowerCase() !== "todos" && subjectParam.toLowerCase() !== "all") {
      const normSubject = subjectParam.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      filteredDescoberta = descobertaBank.filter((item) => {
        const itemAssunto = String(item["Assunto Principal"] || item.assunto_principal || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
        return itemAssunto.includes(normSubject) || normSubject.includes(itemAssunto);
      });
    }
    if (searchQuery) {
      const normSearch = searchQuery.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      filteredDescoberta = filteredDescoberta.filter((item) => {
        const hay = [
          item["Nome da Atividade"] || item.Nome_da_Atividade,
          item["Objetivos da Atividade"] || item.Objetivos_da_Atividade,
          item.Resumo || item.resumo,
          item["Assunto Principal"],
          item.ID
        ].filter(Boolean).join(" ").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
        return hay.includes(normSearch);
      });
    }
    filteredDescoberta = filteredDescoberta.filter((item) => {
      const rawDur = Number(item["Dura\xE7\xE3o sugerida"] ?? item.Duracao_sugerida);
      const duration = !isNaN(rawDur) && rawDur > 0 ? rawDur : 50;
      return duration <= maxDuration;
    });
    const total2 = filteredDescoberta.length;
    const totalPages2 = Math.ceil(total2 / limit) || 1;
    const startIndex2 = (page - 1) * limit;
    const pageItems = filteredDescoberta.slice(startIndex2, startIndex2 + limit);
    const items2 = pageItems.map((item) => {
      const actName = String(item["Nome da Atividade"] || item.Nome_da_Atividade || "").trim();
      const rawDur = Number(item["Dura\xE7\xE3o sugerida"] ?? item.Duracao_sugerida) || 50;
      const detailedDesc = String(item["Objetivos da Atividade"] || item.Objetivos_da_Atividade || "");
      const mats = String(item.Materiais || "Materiais manipul\xE1veis investigativos de Descoberta");
      const assunto = String(item["Assunto Principal"] || item.assunto_principal || "Ci\xEAncia e Descoberta");
      const m1Raw = item["Momento 1 da Atividade"] || item.momento_1_atividade || "";
      const m2Raw = item["Momento 2 da Atividade"] || item.momento_2_atividade || "";
      const m3Raw = item["Momento 3 da Atividade"] || item.momento_3_atividade || "";
      const dedicatedMoments = [];
      if (m1Raw) {
        const match = String(m1Raw).match(/^([^:—\-–(]+(?:\([^)]*min[^)]*\))?)[:—\-–]\s*(.+)$/s);
        dedicatedMoments.push({
          title: match ? match[1].trim() : "1\xBA Momento: Contextualiza\xE7\xE3o e Problematiza\xE7\xE3o",
          text: match ? match[2].trim() : String(m1Raw).trim()
        });
      }
      if (m2Raw) {
        const match = String(m2Raw).match(/^([^:—\-–(]+(?:\([^)]*min[^)]*\))?)[:—\-–]\s*(.+)$/s);
        dedicatedMoments.push({
          title: match ? match[1].trim() : "2\xBA Momento: Investiga\xE7\xE3o Pr\xE1tica e Colaborativa",
          text: match ? match[2].trim() : String(m2Raw).trim()
        });
      }
      if (m3Raw) {
        const match = String(m3Raw).match(/^([^:—\-–(]+(?:\([^)]*min[^)]*\))?)[:—\-–]\s*(.+)$/s);
        dedicatedMoments.push({
          title: match ? match[1].trim() : "3\xBA Momento: S\xEDntese e Compartilhamento",
          text: match ? match[2].trim() : String(m3Raw).trim()
        });
      }
      const executionSteps = Array.isArray(item.execution_steps) && item.execution_steps.length > 0 ? item.execution_steps : dedicatedMoments.map((m, idx) => {
        const norm = normalizeStepTitleToEtapa(m.title, idx + 1);
        return {
          stepNumber: idx + 1,
          title: norm.title,
          durationMinutes: norm.durationMinutes,
          instruction: m.text
        };
      });
      const cleanMoments = executionSteps.map((st) => ({
        title: st.title,
        text: st.instruction
      }));
      const rawLinks = String(item.Links || item.links || "").trim();
      const mediaResources = Array.isArray(item.mediaResources) && item.mediaResources.length > 0 ? item.mediaResources : extractMediaResources(rawLinks, detailedDesc, item.Resumo || item.resumo, mats);
      const cleanSummary = item.Resumo || item.resumo || detailedDesc || `Investiga\xE7\xE3o interdisciplinar do tema ${assunto}.`;
      return {
        id: item.ID,
        ID: item.ID,
        Skil_ID: item.ID,
        skill_code: item.ID,
        competency_code: "DESCOBERTA",
        Competencia: "DESCOBERTA",
        competency_name: assunto,
        Descricao_da_competencia: `Trilha Descoberta: Investiga\xE7\xE3o cient\xEDfica e interdisciplinar em ${assunto}.`,
        Nome_da_Atividade: actName,
        name: actName,
        title: actName,
        activity_name: actName,
        Objetivo: detailedDesc,
        objetivo: detailedDesc,
        Objetivos_da_Atividade: detailedDesc,
        detailed_description: cleanSummary,
        description: cleanSummary,
        "Descri\xE7\xE3o da Atividade": cleanSummary,
        descricao_atividade: cleanSummary,
        momentos_detalhados: cleanMoments,
        execution_steps: executionSteps,
        mediaResources,
        media_resources: mediaResources,
        Links: rawLinks,
        links: rawLinks,
        Resumo: cleanSummary,
        resumo: cleanSummary,
        Prepara\u00E7\u00E3o: item["Prepara\xE7\xE3o"] || item.Preparacao || item.preparacao || "Organizar a sala em ilhas colaborativas e separar os materiais de observa\xE7\xE3o.",
        preparacao: item["Prepara\xE7\xE3o"] || item.Preparacao || item.preparacao || "Organizar a sala em ilhas colaborativas e separar os materiais de observa\xE7\xE3o.",
        "Momento 1 da Atividade": executionSteps[0]?.instruction || m1Raw || "Contextualiza\xE7\xE3o e Problematiza\xE7\xE3o (10 min).",
        momento_1_atividade: executionSteps[0]?.instruction || m1Raw || "Contextualiza\xE7\xE3o e Problematiza\xE7\xE3o (10 min).",
        "Momento 2 da Atividade": executionSteps[1]?.instruction || m2Raw || "Investiga\xE7\xE3o Pr\xE1tica e Colaborativa (30 min).",
        momento_2_atividade: executionSteps[1]?.instruction || m2Raw || "Investiga\xE7\xE3o Pr\xE1tica e Colaborativa (30 min).",
        "Momento 3 da Atividade": executionSteps[2]?.instruction || m3Raw || "S\xEDntese e Compartilhamento (10 min).",
        momento_3_atividade: executionSteps[2]?.instruction || m3Raw || "S\xEDntese e Compartilhamento (10 min).",
        Materiais: mats,
        materials: mats.split(",").map((s) => s.trim()),
        Duracao_sugerida: rawDur,
        suggested_duration_minutes: rawDur,
        duration_minutes: rawDur,
        Nivel: "Desbravador",
        "N\xEDvel": "Desbravador",
        required_level: "Desbravador",
        Quantidade_de_alunos: item["Quantidade de alunos"] || "Pequenos grupos",
        target_group_size: item["Quantidade de alunos"] || "Pequenos grupos",
        Momento_alocado: momentParam || 3,
        Trilha: "Descoberta",
        track: "Descoberta",
        "Assunto Principal": assunto,
        assunto_principal: assunto,
        groupSize: item.groupSize || normalizeStudentGroupSize(item["Quantidade de alunos"]).primary,
        groupSizes: item.groupSizes || normalizeStudentGroupSize(item["Quantidade de alunos"]).all,
        requiresPrintableSheet: typeof item.requiresPrintableSheet === "boolean" ? item.requiresPrintableSheet : detectRequiresPrintableSheet(actName, detailedDesc, mats),
        Mascote: "Milo",
        created_by_ai: false,
        matchScore: 85,
        articulated_skills: ["DESCOBERTA"],
        articulated_competencies: [
          {
            code: "DESCOBERTA",
            name: assunto,
            role: "focal",
            differentiation_note: "Desafio investigativo interdisciplinar"
          }
        ]
      };
    });
    return res.json({
      items: items2,
      total: total2,
      page,
      limit,
      totalPages: totalPages2,
      hasMore: page < totalPages2,
      criteria: {
        track: "Descoberta",
        subject: subjectParam,
        moment: momentParam,
        source_file: "banco_atividades_descoberta.json"
      }
    });
  }
  const authUser = extractUserFromRequest(req);
  const schoolIdForCustom = authUser ? resolveUserSchoolId(authUser) : void 0;
  const customSchoolActivities = repo.getCustomActivities(schoolIdForCustom, track || void 0).map((ca) => ({
    id: ca.id,
    ID: ca.id,
    competencies: [normalizeSkillCode(ca.skill_code) || ca.skill_code],
    rawCompetencies: [ca.skill_code],
    skillIds: [ca.id, ca.skill_code],
    "Skil ID": ca.skill_code,
    Compet\u00EAncia: ca.skill_code,
    "Descri\xE7\xE3o da compet\xEAncia": ca.skill_name || ca.description,
    "Nome da Atividade": ca.title,
    "Objetivos da Atividade": ca.description,
    Resumo: ca.description,
    Materiais: ca.materials,
    "Dura\xE7\xE3o sugerida": ca.duration_minutes,
    Links: ca.links || "",
    "N\xEDvel": ca.required_level,
    "Quantidade de alunos": ca.target_group_size,
    groupSize: normalizeStudentGroupSize(ca.target_group_size).primary,
    groupSizes: normalizeStudentGroupSize(ca.target_group_size).all,
    requiresPrintableSheet: !!ca.requires_printable_sheet,
    execution_steps: ca.execution_steps || [],
    mediaResources: ca.media_resources || [],
    Scaffolding: ca.scaffolding,
    Challenge: ca.challenge,
    track: ca.track,
    created_by_ai: ca.created_by_ai,
    is_custom_school_activity: true
  }));
  const bank = [...customSchoolActivities, ...getTrackActivitiesLazy(track)];
  const { dict } = loadCompetencyDictionary();
  const skillCodesParam = queryParams.skill_codes || queryParams.skillCodes || "";
  const skilIdsParam = queryParams.skil_ids || queryParams.skilIds || "";
  const studentLevelsParam = queryParams.student_levels || queryParams.studentLevels || "";
  const classIdParam = String(queryParams.class_id || queryParams.classId || "").trim();
  const studentIdsParam = queryParams.student_ids || queryParams.studentIds || "";
  const parsedStudentIds = Array.isArray(studentIdsParam) ? studentIdsParam : String(studentIdsParam).split(",").map((s) => s.trim()).filter(Boolean);
  const studentCountParam = Number(queryParams.student_count || queryParams.studentCount) || parsedStudentIds.length || 0;
  const recentlyUsedInClass = /* @__PURE__ */ new Set();
  if (classIdParam) {
    const classPlans = repo.getLessonPlans().filter((p) => p.class_id === classIdParam);
    for (const plan of classPlans) {
      if (!plan.moments) continue;
      for (const m of [plan.moments.moment1, plan.moments.moment2, plan.moments.moment3, plan.moments.moment4]) {
        if (!m) continue;
        if (m.activity_id) recentlyUsedInClass.add(String(m.activity_id).trim().toLowerCase());
        if (m.activity_name) recentlyUsedInClass.add(String(m.activity_name).trim().toLowerCase());
      }
    }
  }
  const targetCodes = Array.isArray(skillCodesParam) ? skillCodesParam : String(skillCodesParam).split(",").map((s) => s.trim()).filter(Boolean);
  const normalizedTargetCodes = Array.from(
    new Set(targetCodes.flatMap((c) => getReconciledSkillCodes(c)))
  );
  const targetSkilIds = Array.isArray(skilIdsParam) ? skilIdsParam : String(skilIdsParam).split(",").map((s) => s.trim()).filter(Boolean);
  const targetLevels = Array.isArray(studentLevelsParam) ? studentLevelsParam : String(studentLevelsParam).split(",").map((s) => s.trim()).filter(Boolean);
  const levelOrder = [
    "Desbravador",
    "Mochileiro",
    "Navegador",
    "Mergulhador",
    "Alpinista",
    "Aviador",
    "Astronauta"
  ];
  const resolveActivityLevel = (item, cleanUpper) => {
    const rawItemLvl = String(item["N\xEDvel"] || item.Nivel || "").trim().toUpperCase();
    const desc = String(item["Descri\xE7\xE3o da compet\xEAncia"] || item.Descricao_da_competencia || "").toUpperCase();
    let actLevel = "Desbravador";
    if (rawItemLvl === "G1" || rawItemLvl.includes("G1") && !rawItemLvl.includes("G2")) actLevel = "Mochileiro";
    else if (rawItemLvl === "G2" || rawItemLvl.includes("G2")) actLevel = "Navegador";
    else if (rawItemLvl === "GA" || rawItemLvl.includes("GA")) actLevel = "Alpinista";
    else if (["DESBRAVADOR", "MOCHILEIRO", "NAVEGADOR", "MERGULHADOR", "ALPINISTA", "AVIADOR", "ASTRONAUTA"].includes(
      rawItemLvl
    )) {
      actLevel = rawItemLvl.charAt(0) + rawItemLvl.slice(1).toLowerCase();
    } else if (desc.includes("ASTRONAUTA")) actLevel = "Astronauta";
    else if (desc.includes("AVIADOR")) actLevel = "Aviador";
    else if (desc.includes("ALPINISTA")) actLevel = "Alpinista";
    else if (desc.includes("MERGULHADOR")) actLevel = "Mergulhador";
    else if (desc.includes("NAVEGADOR")) actLevel = "Navegador";
    else if (desc.includes("MOCHILEIRO")) actLevel = "Mochileiro";
    else {
      const numMatch = cleanUpper.match(/\d+/);
      if (numMatch) {
        const n = parseInt(numMatch[0], 10);
        if (n <= 10) actLevel = "Desbravador";
        else if (n <= 25) actLevel = "Mochileiro";
        else if (n <= 45) actLevel = "Navegador";
        else if (n <= 70) actLevel = "Mergulhador";
        else if (n <= 95) actLevel = "Alpinista";
        else if (n <= 120) actLevel = "Aviador";
        else actLevel = "Astronauta";
      }
    }
    return actLevel;
  };
  const computeActivityMatchScore = (item, itemCompetencies, itemSkillIds, itemId, actLevel, duration) => {
    const matchCode = normalizedTargetCodes.length > 0 && itemCompetencies.some((c) => normalizedTargetCodes.includes(c));
    const matchSkilId = targetSkilIds.length > 0 && (itemSkillIds.some((sid) => targetSkilIds.includes(sid)) || targetSkilIds.includes(itemId));
    const matchesSkill = matchCode || matchSkilId;
    const skillScore = normalizedTargetCodes.length === 0 && targetSkilIds.length === 0 ? 30 : matchesSkill ? 40 : 12;
    const actIdx = Math.max(0, levelOrder.indexOf(actLevel));
    let minLevelDistance = 0;
    if (targetLevels.length > 0) {
      const distances = targetLevels.map((tl) => {
        let cleanLvl = tl;
        if (tl.toUpperCase() === "G1") cleanLvl = "Mochileiro";
        else if (tl.toUpperCase() === "G2") cleanLvl = "Navegador";
        else if (tl.toUpperCase() === "GA") cleanLvl = "Alpinista";
        const tIdx = Math.max(0, levelOrder.indexOf(cleanLvl));
        return Math.abs(actIdx - tIdx);
      });
      minLevelDistance = Math.min(...distances);
    }
    const levelScore = targetLevels.length === 0 ? 20 : minLevelDistance === 0 ? 25 : minLevelDistance === 1 ? 18 : minLevelDistance === 2 ? 10 : 4;
    const groupNorm = item.groupSize ? { primary: item.groupSize, all: item.groupSizes || [item.groupSize] } : normalizeStudentGroupSize(item["Quantidade de alunos"] || item.Quantidade_de_alunos);
    let groupScore = 12;
    if (studentCountParam > 0) {
      const idealGroup = studentCountParam === 1 ? "INDIVIDUAL" : studentCountParam === 2 ? "DUPLA" : studentCountParam <= 6 ? "PEQUENOS_GRUPOS" : "TURMA";
      if (groupNorm.all.includes(idealGroup)) {
        groupScore = 15;
      } else if (idealGroup === "TURMA" && groupNorm.all.includes("PEQUENOS_GRUPOS") || idealGroup === "PEQUENOS_GRUPOS" && groupNorm.all.includes("DUPLA")) {
        groupScore = 11;
      } else {
        groupScore = 6;
      }
    }
    const diffTime = maxDuration - duration;
    const durationScore = diffTime < 0 ? 0 : diffTime <= 15 ? 20 : diffTime <= 30 ? 16 : 12;
    const actNameKey = String(item["Nome da Atividade"] || item.Nome_da_Atividade || "").trim().toLowerCase();
    const wasRecentlyUsed = itemId && recentlyUsedInClass.has(itemId.toLowerCase()) || actNameKey && recentlyUsedInClass.has(actNameKey);
    const recentPenalty = wasRecentlyUsed ? 12 : 0;
    const rawTotal = skillScore + levelScore + groupScore + durationScore - recentPenalty;
    const score = Math.max(5, Math.min(100, Math.round(rawTotal)));
    return { score, matchesSkill, minLevelDistance };
  };
  const candidatesWithScore = [];
  for (const item of bank) {
    const rawCode = String(item["Compet\xEAncia"] || item.Competencia || "").trim();
    const cleanUpper = rawCode.toUpperCase();
    const itemNormCode = normalizeSkillCode(cleanUpper);
    const itemCompetencies = Array.isArray(item.competencies) && item.competencies.length > 0 ? item.competencies : itemNormCode ? [itemNormCode] : [];
    const itemSkillIds = Array.isArray(item.skillIds) && item.skillIds.length > 0 ? item.skillIds : [String(item["Skil ID"] || item.Skil_ID || "").trim()].filter(Boolean);
    const itemId = String(item.ID || "").trim();
    let itemTrack = item.track || "Habilidades para a Vida";
    if (!item.track) {
      if (cleanUpper.startsWith("H")) itemTrack = "Habilidades para a Vida";
      else if (cleanUpper.startsWith("L")) itemTrack = "Leitura";
      else if (cleanUpper.startsWith("MA") || cleanUpper.startsWith("MB") || cleanUpper.startsWith("MC"))
        itemTrack = "Matem\xE1tica";
      else if (cleanUpper.startsWith("E")) itemTrack = "Reda\xE7\xE3o";
      else if (cleanUpper.startsWith("I")) itemTrack = "Ingl\xEAs";
      else if (cleanUpper.startsWith("D")) itemTrack = "Descoberta";
    }
    if (track) {
      if (track === "Linguagens" || track === "L\xEDngua Portuguesa" || track === "Portugu\xEAs") {
        if (itemTrack !== "Leitura" && itemTrack !== "Reda\xE7\xE3o") {
          continue;
        }
      } else if (itemTrack !== track) {
        continue;
      }
    }
    const rawDur = Number(item["Dura\xE7\xE3o sugerida"] ?? item.Duracao_sugerida);
    const duration = !isNaN(rawDur) && rawDur > 0 ? rawDur : momentParam === 3 ? 35 : 15;
    if (duration > maxDuration) {
      continue;
    }
    if (searchQuery) {
      const norm = (s) => String(s ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
      const qWords = norm(searchQuery).split(/\s+/).filter(Boolean);
      const nameNorm = norm(item["Nome da Atividade"] || item.Nome_da_Atividade || "");
      const matchesName = qWords.length > 0 && qWords.every((w) => nameNorm.includes(w));
      if (!matchesName) {
        const otherNorm = norm(
          String(item["Descri\xE7\xE3o da compet\xEAncia"] || "") + " " + String(item["Objetivos da Atividade"] || "") + " " + String(item.Resumo || "") + " " + itemCompetencies.join(" ")
        );
        if (!qWords.every((w) => otherNorm.includes(w))) {
          continue;
        }
      }
    }
    const actLevel = resolveActivityLevel(item, cleanUpper);
    const { score, matchesSkill, minLevelDistance } = computeActivityMatchScore(
      item,
      itemCompetencies,
      itemSkillIds,
      itemId,
      actLevel,
      duration
    );
    candidatesWithScore.push({
      item,
      matchScore: score,
      matchesSkill,
      minLevelDistance
    });
  }
  let strictCandidates = candidatesWithScore;
  if (!searchQuery && momentParam !== 1) {
    if (normalizedTargetCodes.length > 0 || targetSkilIds.length > 0) {
      const skillMatched = strictCandidates.filter((c) => c.matchesSkill);
      if (skillMatched.length > 0) {
        strictCandidates = skillMatched;
      }
    }
    if (targetLevels.length > 0) {
      const levelMatched = strictCandidates.filter((c) => c.minLevelDistance <= 1);
      if (levelMatched.length > 0) {
        strictCandidates = levelMatched;
      }
    }
  }
  strictCandidates.sort((a, b) => b.matchScore - a.matchScore);
  const total = strictCandidates.length;
  const totalPages = Math.ceil(total / limit) || 1;
  const startIndex = (page - 1) * limit;
  const rawPageEntries = strictCandidates.slice(startIndex, startIndex + limit);
  const items = rawPageEntries.map(({ item, matchScore }) => {
    const rawCode = String(item["Compet\xEAncia"] || item.Competencia || "").trim();
    const cleanUpper = rawCode.toUpperCase();
    const primaryCode = normalizeSkillCode(cleanUpper) || rawCode;
    const competencies = Array.isArray(item.competencies) && item.competencies.length > 0 ? item.competencies : primaryCode ? [primaryCode] : [];
    const desc = String(item["Descri\xE7\xE3o da compet\xEAncia"] || item.Descricao_da_competencia || "").trim();
    const skilId = String(item["Skil ID"] || item.Skil_ID || item.ID || "").trim();
    let itemTrack = item.track || "Habilidades para a Vida";
    if (!item.track) {
      if (cleanUpper.startsWith("H")) itemTrack = "Habilidades para a Vida";
      else if (cleanUpper.startsWith("L")) itemTrack = "Leitura";
      else if (cleanUpper.startsWith("MA") || cleanUpper.startsWith("MB") || cleanUpper.startsWith("MC"))
        itemTrack = "Matem\xE1tica";
      else if (cleanUpper.startsWith("E")) itemTrack = "Reda\xE7\xE3o";
      else if (cleanUpper.startsWith("I")) itemTrack = "Ingl\xEAs";
      else if (cleanUpper.startsWith("D")) itemTrack = "Descoberta";
    }
    let actName = String(item["Nome da Atividade"] || item.Nome_da_Atividade || "").trim();
    if (!actName) {
      const shortDesc = desc.length > 55 ? desc.slice(0, 52) + "..." : desc;
      if (itemTrack === "Habilidades para a Vida") actName = `Roda & Viv\xEAncia: ${shortDesc || primaryCode}`;
      else if (itemTrack === "Matem\xE1tica") actName = `Laborat\xF3rio Matem\xE1tico: ${shortDesc || primaryCode}`;
      else if (itemTrack === "Reda\xE7\xE3o") actName = `Oficina Autoral: ${shortDesc || primaryCode}`;
      else if (itemTrack === "Ingl\xEAs") actName = `Immersion Practice: ${shortDesc || primaryCode}`;
      else actName = `Laborat\xF3rio Pr\xE1tico: ${shortDesc || primaryCode}`;
    }
    const actLevel = resolveActivityLevel(item, cleanUpper);
    const rawDur = Number(item["Dura\xE7\xE3o sugerida"] ?? item.Duracao_sugerida);
    const duration = !isNaN(rawDur) && rawDur > 0 ? rawDur : momentParam === 3 ? 35 : 15;
    const rawDescText = String(
      item["Objetivos da Atividade"] || item.Objetivos_da_Atividade || item.detailed_description || ""
    ).trim();
    const structuredParsed = item.parsedObjectives || parseStructuredActivityObjectives(rawDescText, {
      resumo: item.Resumo || item.resumo,
      preparacao: item["Prepara\xE7\xE3o pr\xE9via"] || item.Prepara\u00E7\u00E3o || item.preparacao,
      objetivo: item.Objetivo || item.objetivo
    });
    const realResumo = structuredParsed.summary;
    const realPrep = structuredParsed.preparation;
    const realObj = structuredParsed.objective || desc || primaryCode;
    const realDesc = structuredParsed.description || realResumo || realObj;
    const realMoments = structuredParsed.moments || [];
    const executionSteps = Array.isArray(item.execution_steps) && item.execution_steps.length > 0 ? item.execution_steps : structuredParsed.execution_steps || [];
    const mats = String(
      item.Materiais || "Fichas did\xE1ticas ATIVA, Materiais manipul\xE1veis, Caderno de Registro / Portf\xF3lio"
    );
    const mascot = itemTrack === "Habilidades para a Vida" ? "Garu" : itemTrack === "Matem\xE1tica" ? "Cl\xE9o" : "Guima";
    const groupNorm = item.groupSize ? { primary: item.groupSize, all: item.groupSizes || [item.groupSize] } : normalizeStudentGroupSize(item["Quantidade de alunos"] || item.Quantidade_de_alunos);
    const requiresPrintable = typeof item.requiresPrintableSheet === "boolean" ? item.requiresPrintableSheet : detectRequiresPrintableSheet(actName, rawDescText, mats);
    const rawLinkField = String(item.Links || item.links || item.Link || item.link || "").trim();
    const validLinkStr = isValidExternalLink2(rawLinkField) ? rawLinkField : "";
    const mediaResources = Array.isArray(item.mediaResources) && item.mediaResources.length > 0 ? item.mediaResources : extractMediaResources(rawLinkField, rawDescText, mats);
    return {
      id: item.ID,
      ID: item.ID,
      Skil_ID: skilId,
      skill_code: skilId,
      competency_code: primaryCode,
      Competencia: primaryCode,
      competency_name: primaryCode,
      competencies,
      Descricao_da_competencia: desc,
      Nome_da_Atividade: actName,
      name: actName,
      title: actName,
      activity_name: actName,
      Objetivo: realObj,
      objetivo: realObj,
      Objetivos_da_Atividade: realObj,
      detailed_description: realDesc,
      description: realDesc,
      Resumo: realResumo,
      resumo: realResumo,
      Prepara\u00E7\u00E3o: realPrep,
      preparacao: realPrep,
      "Descri\xE7\xE3o da Atividade": realDesc,
      descricao_atividade: realDesc,
      momentos_detalhados: realMoments,
      execution_steps: executionSteps,
      mediaResources,
      media_resources: mediaResources,
      variations: structuredParsed.variations,
      parsedObjectives: structuredParsed,
      requiresPrintableSheet: requiresPrintable,
      groupSize: groupNorm.primary,
      groupSizes: groupNorm.all,
      "Momento 1 da Atividade": executionSteps[0]?.instruction || realMoments[0]?.text || item["Momento 1 da Atividade"] || item.momento_1_atividade || `Contextualiza\xE7\xE3o & Problematiza\xE7\xE3o com a mascote ${mascot}.`,
      momento_1_atividade: executionSteps[0]?.instruction || realMoments[0]?.text || item["Momento 1 da Atividade"] || item.momento_1_atividade || `Contextualiza\xE7\xE3o & Problematiza\xE7\xE3o com a mascote ${mascot}.`,
      "Momento 2 da Atividade": executionSteps[1]?.instruction || realMoments[1]?.text || item["Momento 2 da Atividade"] || item.momento_2_atividade || `Investiga\xE7\xE3o Pr\xE1tica Colaborativa em duplas ou pequenos grupos com media\xE7\xE3o para ${primaryCode}.`,
      momento_2_atividade: executionSteps[1]?.instruction || realMoments[1]?.text || item["Momento 2 da Atividade"] || item.momento_2_atividade || `Investiga\xE7\xE3o Pr\xE1tica Colaborativa em duplas ou pequenos grupos com media\xE7\xE3o para ${primaryCode}.`,
      "Momento 3 da Atividade": executionSteps[2]?.instruction || realMoments[2]?.text || item["Momento 3 da Atividade"] || item.momento_3_atividade || `S\xEDntese Coletiva, Autoavalia\xE7\xE3o e Registro no Caderno de Portf\xF3lio.`,
      momento_3_atividade: executionSteps[2]?.instruction || realMoments[2]?.text || item["Momento 3 da Atividade"] || item.momento_3_atividade || `S\xEDntese Coletiva, Autoavalia\xE7\xE3o e Registro no Caderno de Portf\xF3lio.`,
      Materiais: mats,
      materials: mats.split(",").map((s) => s.trim()),
      Duracao_sugerida: duration,
      suggested_duration_minutes: duration,
      duration_minutes: duration,
      Links: validLinkStr || (mediaResources[0]?.url ?? ""),
      links: validLinkStr || (mediaResources[0]?.url ?? ""),
      Nivel: actLevel,
      "N\xEDvel": actLevel,
      required_level: actLevel,
      raw_level: item["N\xEDvel"] || item.Nivel,
      Quantidade_de_alunos: item["Quantidade de alunos"] || item.Quantidade_de_alunos || "Pequenos grupos de 3 a 4 alunos",
      target_group_size: item["Quantidade de alunos"] || item.Quantidade_de_alunos || "Pequenos grupos de 3 a 4 alunos",
      Momento_alocado: momentParam,
      Trilha: itemTrack,
      track: itemTrack,
      Scaffolding: structuredParsed.variations?.G1 || item.Scaffolding || `Oferecer apoio visual e tutoria mediada entre pares para ${primaryCode}.`,
      scaffolding: structuredParsed.variations?.G1 || item.Scaffolding || `Oferecer apoio visual e tutoria mediada entre pares para ${primaryCode}.`,
      Challenge: structuredParsed.variations?.GA || structuredParsed.variations?.G2 || item.Challenge || `Desafio de investiga\xE7\xE3o aut\xF4noma e novo contexto para ${primaryCode}.`,
      challenge: structuredParsed.variations?.GA || structuredParsed.variations?.G2 || item.Challenge || `Desafio de investiga\xE7\xE3o aut\xF4noma e novo contexto para ${primaryCode}.`,
      Mascote: mascot,
      created_by_ai: !!item.created_by_ai,
      is_custom_school_activity: !!item.is_custom_school_activity,
      matchScore,
      articulated_skills: competencies,
      articulated_competencies: competencies.map((code, idx) => {
        const compEntry = dict.get(code);
        const compDesc = compEntry?.description || desc;
        return {
          code,
          name: compDesc ? `${code} - ${compDesc.slice(0, 45)}...` : code,
          role: idx === 0 ? "focal" : "apoio",
          differentiation_note: idx === 0 ? "Foco central da interven\xE7\xE3o pedag\xF3gica direta" : "Compet\xEAncia articulada da mesma atividade"
        };
      })
    };
  });
  res.json({
    items,
    total,
    page,
    limit,
    totalPages,
    hasMore: page < totalPages,
    criteria: {
      track,
      skill_codes: targetCodes,
      skil_ids: targetSkilIds,
      moment: momentParam,
      max_duration: maxDuration
    }
  });
};
app.get("/api/activities/search", handleActivitySearch);
app.post("/api/activities/search", handleActivitySearch);
app.get("/api/competencies", (_req, res) => {
  const { list } = getBankData();
  res.json(list);
});
function findSanitizedActivityById(activityId, trackHint) {
  const cleanId = String(activityId || "").trim();
  if (!cleanId) return null;
  const candidateTracks = [];
  if (trackHint) {
    const normTrack = normalizeTrackParameter(trackHint).canonicalTrack;
    candidateTracks.push(normTrack);
  }
  for (const t of [
    "Leitura",
    "Reda\xE7\xE3o",
    "Matem\xE1tica",
    "Ingl\xEAs",
    "Habilidades para a Vida",
    "Descoberta"
  ]) {
    if (!candidateTracks.includes(t)) candidateTracks.push(t);
  }
  for (const t of candidateTracks) {
    const bank = getTrackActivitiesLazy(t);
    const hit = bank.find(
      (item) => String(item.ID || item.id || "").trim().toUpperCase() === cleanId.toUpperCase() || String(item["Skil ID"] || item.Skil_ID || "").trim().toUpperCase() === cleanId.toUpperCase()
    );
    if (hit) return hit;
  }
  const acolhimentoHit = getAcolhimentoActivitiesLazy().find(
    (item) => String(item.ID || item.id || "").trim().toUpperCase() === cleanId.toUpperCase()
  );
  if (acolhimentoHit) return acolhimentoHit;
  const seedHit = dbActivities.find(
    (a) => String(a.id || "").trim().toUpperCase() === cleanId.toUpperCase() || String(a.skill_code || "").trim().toUpperCase() === cleanId.toUpperCase()
  );
  if (seedHit) {
    return {
      ID: seedHit.id,
      id: seedHit.id,
      Compet\u00EAncia: seedHit.skill_code,
      "Nome da Atividade": seedHit.title || seedHit.name || seedHit.id,
      "Objetivos da Atividade": seedHit.description,
      Materiais: Array.isArray(seedHit.materials) ? seedHit.materials.join(", ") : seedHit.materials || "",
      "Dura\xE7\xE3o sugerida": seedHit.duration_minutes || 35,
      N\u00EDvel: seedHit.required_level,
      track: seedHit.track
    };
  }
  return null;
}
app.get(
  "/api/classes/:classId/zdp-radar",
  requireAuth,
  requireSchoolScope,
  (req, res) => {
    const scope = req.schoolScope;
    const currentUser = req.authUser;
    const classId = String(req.params.classId || "").trim();
    const targetClass = repo.findClassById(classId);
    if (!targetClass) {
      return res.status(404).json({
        error: `Turma "${classId}" n\xE3o encontrada.`
      });
    }
    if (!scope.isGlobalAdmin && !scope.allowedClassIds.has(targetClass.id)) {
      return res.status(403).json({
        error: "Acesso negado (HTTP 403 Forbidden \u2014 Escopo Escolar): Esta turma n\xE3o pertence \xE0 sua escola ou \xE0s suas equipes autorizadas."
      });
    }
    const rawTrackParam = typeof req.query.track === "string" && req.query.track.trim() ? req.query.track.trim() : "Leitura";
    const parsedTrack = ZdpRadarQuerySchema.safeParse({ track: rawTrackParam });
    if (!parsedTrack.success) {
      return res.status(400).json({
        error: "Par\xE2metro track inv\xE1lido. Valores aceitos: Leitura, Escrita, Matem\xE1tica, Ingl\xEAs ou Habilidades para a Vida.",
        details: parsedTrack.error.flatten()
      });
    }
    const { canonicalTrack } = normalizeTrackParameter(parsedTrack.data.track);
    const { list: competencyCatalog } = loadCompetencyDictionary();
    const trackActivities = getTrackActivitiesLazy(canonicalTrack);
    const radarPayload = buildClassZdpRadarFromRepository(repo, {
      classId: targetClass.id,
      requestedTrack: parsedTrack.data.track,
      competencyCatalog,
      trackActivities,
      actor: {
        userId: currentUser.id,
        role: currentUser.role,
        email: currentUser.email,
        schoolId: targetClass.school_id || repo.resolveUserSchoolId(currentUser),
        ipAddress: getRequestIp(req)
      }
    });
    if (!radarPayload) {
      return res.status(404).json({
        error: `Turma "${classId}" n\xE3o encontrada.`
      });
    }
    return res.json(radarPayload);
  }
);
app.post(
  "/api/ai/zdp-adapt",
  requireAuth,
  requireWriteAccess,
  async (req, res) => {
    const currentUser = req.authUser;
    const parsedBody = ZdpAdaptRequestSchema.safeParse(req.body);
    if (!parsedBody.success) {
      return res.status(400).json({
        error: "Payload inv\xE1lido para adapta\xE7\xE3o ZDP do Momento 3.",
        details: parsedBody.error.flatten()
      });
    }
    const input = parsedBody.data;
    const activityRecord = findSanitizedActivityById(input.activityId);
    const adaptation = await generateZdpAdaptationWithRepository(repo, {
      input,
      activityRecord,
      actor: {
        userId: currentUser.id,
        role: currentUser.role,
        email: currentUser.email,
        schoolId: repo.resolveUserSchoolId(currentUser),
        ipAddress: getRequestIp(req)
      }
    });
    return res.json(adaptation);
  }
);
app.post(
  "/api/activities/:activityId/printable-sheet",
  requireAuth,
  async (req, res, next) => {
    const user = req.authUser;
    const roleUpper = String(user.role || "").toUpperCase();
    if (roleUpper === "ALUNO" || roleUpper === "STUDENT") {
      return res.status(403).json({
        error: "Acesso negado (HTTP 403 Forbidden \u2014 RBAC): O gerador de Folha Imprim\xEDvel A4 e Gabarito do Professor \xE9 restrito a docentes, coordenadores, diretores e administradores."
      });
    }
    const forceRegenerate = String(req.query.forceRegenerate || "").toLowerCase() === "true" || req.body?.forceRegenerate === true;
    const actor = {
      userId: user.id,
      role: user.role,
      email: user.email,
      schoolId: repo.resolveUserSchoolId(user),
      ipAddress: getRequestIp(req)
    };
    if (forceRegenerate) {
      return requireWriteAccess(req, res, async () => {
        try {
          const activityId = String(req.params.activityId || "").trim();
          const activityRecord = findSanitizedActivityById(activityId, req.body?.track) || req.body?.activity || null;
          if (!activityRecord && !req.body?.activity) {
            return res.status(404).json({
              error: `Atividade "${activityId}" n\xE3o encontrada no banco saneado.`
            });
          }
          const sheet = await generatePrintableSheetWithRepository(repo, {
            activityId,
            forceRegenerate: true,
            activityRecord,
            actor
          });
          return res.json(sheet);
        } catch (err) {
          next(err);
        }
      });
    }
    try {
      const activityId = String(req.params.activityId || "").trim();
      const activityRecord = findSanitizedActivityById(activityId, req.body?.track) || req.body?.activity || null;
      if (!activityRecord && !req.body?.activity) {
        return res.status(404).json({
          error: `Atividade "${activityId}" n\xE3o encontrada no banco saneado.`
        });
      }
      const sheet = await generatePrintableSheetWithRepository(repo, {
        activityId,
        forceRegenerate: false,
        activityRecord,
        actor
      });
      return res.json(sheet);
    } catch (err) {
      next(err);
    }
  }
);
app.post("/api/activities/generate-ai", requireAuth, requireWriteAccess, requireSchoolScope, async (req, res) => {
  const scope = req.schoolScope;
  const {
    moment,
    track,
    skill_code,
    target_skills,
    class_id,
    student_levels,
    student_ids,
    students,
    remaining_time,
    custom_prompt,
    moment3_activity
  } = req.body;
  const targetMoment = Number(moment) || 3;
  const targetTrack = track || "Habilidades para a Vida";
  const normalizedTargetCode = normalizeSkillCode(String(skill_code || "H1")) || "H1";
  const targetDuration = Math.min(Number(remaining_time) || 30, targetMoment === 3 ? 35 : 15);
  const isMomento4 = targetMoment === 4;
  const allStudents = repo.getStudents();
  const scopedStudents = allStudents.filter((s) => scope.isGlobalAdmin || scope.allowedClassIds.has(s.class_id));
  const requestedStudentIds = Array.isArray(student_ids) ? student_ids.map((id) => String(id).trim()).filter(Boolean) : typeof student_ids === "string" ? student_ids.split(",").map((s) => s.trim()).filter(Boolean) : [];
  let rawStudentList = [];
  if (Array.isArray(students) && students.length > 0) {
    rawStudentList = students;
  } else if (requestedStudentIds.length > 0) {
    const idSet = new Set(requestedStudentIds);
    rawStudentList = scopedStudents.filter((s) => idSet.has(s.id));
  } else if (class_id && typeof class_id === "string" && class_id.trim()) {
    rawStudentList = scopedStudents.filter((s) => s.class_id === class_id.trim());
  }
  const { list } = getBankData();
  const trackOrderedSkills = list.filter((c) => c.track === targetTrack).map((c) => c.code);
  const rawTargetSkills = Array.isArray(target_skills) ? target_skills.map((s) => String(s).trim()).filter(Boolean) : typeof target_skills === "string" ? target_skills.split(",").map((s) => s.trim()).filter(Boolean) : [normalizedTargetCode];
  const safeAiPayload = anonymizeForAI({
    students: rawStudentList,
    targetSkills: rawTargetSkills.length > 0 ? rawTargetSkills : [normalizedTargetCode],
    competencyCodes: [normalizedTargetCode],
    trackOrderedSkills,
    track: targetTrack,
    customPrompt: typeof custom_prompt === "string" ? custom_prompt : "",
    fallbackLevels: Array.isArray(student_levels) && student_levels.length > 0 ? student_levels : ["Mochileiro"],
    knownStudentNames: allStudents.map((s) => s.name)
  });
  const targetCode = safeAiPayload.competencyCodes[0] || normalizedTargetCode;
  const safeCustomPrompt = safeAiPayload.sanitizedCustomPrompt;
  const primaryZdpLevel = safeAiPayload.zdpLevels[0] || "Mochileiro";
  const zdpNextSummary = safeAiPayload.zdpNextSkills.join(", ");
  const levelDistSummary = Object.entries(safeAiPayload.levelDistribution).map(([lvl, cnt]) => `${lvl}: ${cnt} aluno(s)`).join(", ");
  const m3Name = moment3_activity?.name || moment3_activity?.activity_name || moment3_activity?.Nome_da_Atividade || "Oficina Pr\xE1tica de Investiga\xE7\xE3o";
  const m3Track = moment3_activity?.track || targetTrack;
  const m3Subject = moment3_activity?.["Assunto Principal"] || moment3_activity?.subject || "";
  const m3Desc = moment3_activity?.description || moment3_activity?.Objetivos_da_Atividade || "";
  const m3Code = normalizeSkillCode(String(moment3_activity?.skill_code || targetCode)) || targetCode;
  const compInfo = list.find((c) => c.code === targetCode || c.normalizedCode === targetCode);
  const compDesc = compInfo ? compInfo.description : `Compet\xEAncia curricular ${targetCode} da trilha ${targetTrack}`;
  let generatedActivity = null;
  let usedFallback = false;
  let fallbackReason = "";
  try {
    if (process.env.GEMINI_API_KEY) {
      let prompt = "";
      if (isMomento4) {
        prompt = `Voc\xEA \xE9 um especialista s\xEAnior em pedagogia hist\xF3rico-cultural de Lev Vygotsky, metacogni\xE7\xE3o, metodologias ativas e avalia\xE7\xE3o formativa com Portf\xF3lio do Aluno.
Crie UMA \xDANICA atividade estruturada e completa de REVIS\xC3O E SISTEMATIZA\xC7\xC3O (Momento 4 da aula ATIVA).
Esta atividade DEVE ANALISAR COMPLETAMENTE a atividade selecionada no Momento 3 e gerar uma Atividade de Revis\xE3o e Sistematiza\xE7\xE3o contextualizada exatamente para o perfil ZDP dos alunos selecionados.

DADOS DA ATIVIDADE DO MOMENTO 3 E PERFIL ZDP DOS ALUNOS SELECIONADOS (ANONIMIZADOS - LGPD Art. 14):
- Nome da Atividade do Momento 3: "${m3Name}"
- Trilha: ${m3Track} ${m3Subject ? `(Tema: ${m3Subject})` : ""}
- Compet\xEAncia Principal Trabalhada no Momento 3: ${m3Code}
- Compet\xEAncias na ZDP (Pr\xF3ximo Passo N+1 do Grupo): ${zdpNextSummary}
- Compet\xEAncias J\xE1 Dominadas pelo Grupo (Base Real): ${safeAiPayload.masteredSkillsAggregated.slice(0, 12).join(", ") || "Em sondagem inicial"}
- Conte\xFAdo / Objetivos / O que foi investigado no Momento 3: ${m3Desc}
- Dura\xE7\xE3o do Momento 4: ${targetDuration} minutos
- Distribui\xE7\xE3o An\xF4nima de N\xEDveis ZDP do Grupo: ${levelDistSummary}
- Faixa Et\xE1ria Aproximada: ${safeAiPayload.ageRangeLabel}
- Quantidade Exata de Alunos Selecionados: ${safeAiPayload.studentCount}
${safeCustomPrompt ? `- Diretrizes adicionais do professor: ${safeCustomPrompt}` : ""}

DIRETRIZES PEDAG\xD3GICAS OBRIGAT\xD3RIAS PARA ESTE MOMENTO 4:
1. Conectar diretamente e citar os conceitos, procedimentos e conclus\xF5es espec\xEDficas vivenciadas em "${m3Name}".
2. Estruturar o passo a passo interno da revis\xE3o em 3 Etapas claras (Etapa 1: Retomada Ativa, Etapa 2: Din\xE2mica de Fixa\xE7\xE3o e Checagem de Evid\xEAncias ZDP, Etapa 3: Sistematiza\xE7\xE3o e Registro no Portf\xF3lio do Aluno).
3. Incluir perguntas-chave e crit\xE9rios concretos de verifica\xE7\xE3o de evid\xEAncias para o check-in formativo das compet\xEAncias ${zdpNextSummary}.

Retorne ESTRITAMENTE um objeto JSON v\xE1lido com os seguintes campos:
{
  "Nome_da_Atividade": "Nome criativo e pedag\xF3gico da revis\xE3o contextualizada para ${m3Name}",
  "Resumo": "Resumo pedag\xF3gico conciso (2 a 3 frases) conectando os conceitos de ${m3Name} \xE0 verifica\xE7\xE3o das compet\xEAncias ${zdpNextSummary}.",
  "Preparacao": "Instru\xE7\xF5es pr\xE9vias para o professor organizar o espa\xE7o e os portf\xF3lios dos ${safeAiPayload.studentCount} alunos.",
  "Objetivo": "Objetivo pedag\xF3gico claro da revis\xE3o, fixa\xE7\xE3o de conte\xFAdo e verifica\xE7\xE3o formativa na ZDP.",
  "Etapa_1_da_Atividade": "Etapa 1 \u2014 Retomada Ativa (3 a 5 min): Como o professor inicia a roda de conversa ou questionamento disparador relembrando o que foi feito em ${m3Name}.",
  "Etapa_2_da_Atividade": "Etapa 2 \u2014 Din\xE2mica de Fixa\xE7\xE3o e Evid\xEAncias ZDP (6 a 10 min): Como os alunos realizam o quiz em pares, 'escrever para o outro responder' ou mapa mental calibrado para os n\xEDveis ${safeAiPayload.zdpLevels.join(", ")}.",
  "Etapa_3_da_Atividade": "Etapa 3 \u2014 Sistematiza\xE7\xE3o & Registro no Portf\xF3lio (4 a 6 min): Passo a passo de como o aluno produz o registro autoral e como o professor verifica o dom\xEDnio de ${zdpNextSummary}.",
  "Materiais": "Caderno de Portf\xF3lio do Aluno, fichas de registro, post-its, canetas coloridas, lousa",
  "Duracao_sugerida": ${targetDuration},
  "Quantidade_de_alunos": "${safeAiPayload.studentCount <= 2 ? "Dupla produtiva ZDP" : safeAiPayload.studentCount <= 6 ? `Pequeno grupo ZDP (${safeAiPayload.studentCount} alunos)` : `Turma (${safeAiPayload.studentCount} alunos) com partilha em duplas`}",
  "Scaffolding": "Orienta\xE7\xF5es de media\xE7\xE3o ZDP para apoiar alunos que apresentaram d\xFAvidas na atividade ${m3Name}",
  "Challenge": "Desafio metacognitivo para alunos que j\xE1 demonstraram dom\xEDnio das compet\xEAncias ${zdpNextSummary}"
}`;
      } else {
        prompt = `Voc\xEA \xE9 um especialista em pedagogia hist\xF3rico-cultural de Lev Vygotsky, BNCC e ODS 4 da ONU.
Crie UMA atividade educacional in\xE9dita para a plataforma ATIVA calibrada especificamente para a Zona de Desenvolvimento Proximal (N+1) dos alunos selecionados.

DADOS DE ENTRADA DO GRUPO SELECIONADO (ANONIMIZADOS - LGPD Art. 14):
- Momento da Aula: Momento ${targetMoment} (${targetMoment === 1 ? "Acolhimento e Engajamento" : targetMoment === 2 ? "Habilidades para a Vida" : "Laborat\xF3rio Principal da Trilha"})
- Trilha: ${safeAiPayload.track}
- Compet\xEAncia Focal Alvo: ${targetCode} (${compDesc})
- Compet\xEAncias na ZDP (Pr\xF3ximo Passo N+1 do Grupo): ${zdpNextSummary}
- Compet\xEAncias J\xE1 Dominadas pelo Grupo (Base Real): ${safeAiPayload.masteredSkillsAggregated.slice(0, 12).join(", ") || "Em sondagem inicial"}
- Dura\xE7\xE3o Restante / Sugerida: ${targetDuration} minutos (n\xE3o exceder!)
- Distribui\xE7\xE3o An\xF4nima de N\xEDveis ZDP do Grupo: ${levelDistSummary}
- Faixa Et\xE1ria Aproximada: ${safeAiPayload.ageRangeLabel}
- Quantidade Exata de Alunos Selecionados: ${safeAiPayload.studentCount}
${safeCustomPrompt ? `- Instru\xE7\xF5es adicionais do professor: ${safeCustomPrompt}` : ""}

Retorne ESTRITAMENTE um objeto JSON v\xE1lido com os campos (use a terminologia "Etapa 1", "Etapa 2", "Etapa 3" para as etapas internas da atividade):
{
  "Nome_da_Atividade": "Nome criativo, claro e instigante",
  "Resumo": "Resumo pedag\xF3gico limpo da atividade (sem repetir o passo a passo das etapas)",
  "Preparacao": "Prepara\xE7\xE3o pr\xE1tica antes da atividade",
  "Objetivo": "Objetivo pedag\xF3gico direto focado no avan\xE7o N+1 para ${zdpNextSummary}",
  "Etapa_1_da_Atividade": "Etapa 1 \u2014 Contextualiza\xE7\xE3o e Disparador (instru\xE7\xE3o clara de execu\xE7\xE3o)",
  "Etapa_2_da_Atividade": "Etapa 2 \u2014 Investiga\xE7\xE3o Pr\xE1tica e Colaborativa (instru\xE7\xE3o clara de execu\xE7\xE3o)",
  "Etapa_3_da_Atividade": "Etapa 3 \u2014 S\xEDntese e Verifica\xE7\xE3o Formativa (instru\xE7\xE3o clara de execu\xE7\xE3o)",
  "Materiais": "Lista de materiais concretos separados por v\xEDrgula",
  "Duracao_sugerida": ${targetDuration},
  "Quantidade_de_alunos": "${safeAiPayload.studentCount === 1 ? "Individual com media\xE7\xE3o docente" : safeAiPayload.studentCount === 2 ? "Dupla produtiva ZDP" : safeAiPayload.studentCount <= 6 ? `Pequeno grupo produtivo (${safeAiPayload.studentCount} alunos)` : "Pequenos grupos ou duplas produtivas"}",
  "Scaffolding": "Dica concreta de andaime (scaffolding) para os alunos em transi\xE7\xE3o para ${targetCode}",
  "Challenge": "Dica concreta de expans\xE3o para os alunos que consolidarem ${targetCode} rapidamente"
}`;
      }
      const aiResponse = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: prompt,
        config: {
          temperature: 0.7,
          responseMimeType: "application/json"
        }
      });
      if (aiResponse.text) {
        generatedActivity = JSON.parse(aiResponse.text);
      } else {
        usedFallback = true;
        fallbackReason = "Resposta vazia retornada pelo modelo Gemini 2.5 Flash";
      }
    } else {
      usedFallback = true;
      fallbackReason = "GEMINI_API_KEY n\xE3o configurada no ambiente do servidor";
    }
  } catch (err) {
    console.warn("[Gemini AI /api/activities/generate-ai] Falha ao gerar via API, aplicando fallback expl\xEDcito:", err);
    usedFallback = true;
    fallbackReason = err?.message || "Falha na chamada ao modelo Gemini 2.5 Flash";
  }
  const isCreatedByAi = !usedFallback && !!generatedActivity;
  const actId = isCreatedByAi ? `ACT-AI-${Date.now()}` : `ACT-LOCAL-${Date.now()}`;
  const matsStr = generatedActivity?.Materiais || (isMomento4 ? "Caderno de Portf\xF3lio, Post-its, L\xE1pis grafite, Lousa da sala" : "Cart\xF5es did\xE1ticos visuais ATIVA, Fichas de registro autoral, Materiais manipul\xE1veis");
  let mascot = "Garu";
  if (targetTrack === "Matem\xE1tica") mascot = "Cl\xE9o";
  else if (targetTrack === "Leitura") mascot = "Guima";
  else if (targetTrack === "Reda\xE7\xE3o") mascot = "Ayla";
  else if (targetTrack === "Ingl\xEAs") mascot = "Leo";
  else if (targetTrack === "Descoberta") mascot = "Milo";
  const defaultActName = isMomento4 ? `Roda de S\xEDntese, Quiz entre Pares & Portf\xF3lio: Revisando "${m3Name}"` : `Oficina Estruturada ZDP: ${targetCode} (${isCreatedByAi ? "Criada por IA" : "Modelo Local"})`;
  const defaultResumo = isMomento4 ? `Revis\xE3o e sistematiza\xE7\xE3o da atividade "${m3Name}" alinhada \xE0s compet\xEAncias ZDP (${zdpNextSummary}) para ${safeAiPayload.studentCount} aluno(s) nos n\xEDveis ${safeAiPayload.zdpLevels.join(", ")}.` : `Atividade pr\xE1tica estruturada para o Momento ${targetMoment} focada no avan\xE7o ZDP (N+1) da compet\xEAncia ${targetCode}: ${compDesc}.`;
  const defaultPrep = isMomento4 ? `Disponibilizar os Cadernos e Fichas de Portf\xF3lio do Aluno para os ${safeAiPayload.studentCount} estudantes; organizar a roda de s\xEDntese e o espa\xE7o no quadro para consolidar "${m3Name}".` : "Organizar os estudantes em agrupamento produtivo ZDP, apresentar a pergunta disparadora e distribuir os materiais manipul\xE1veis.";
  const defaultStep1 = isMomento4 ? `O professor re\xFAne o grupo (${safeAiPayload.studentCount} aluno(s)) e lan\xE7a duas perguntas disparadoras resgatando as descobertas pr\xE1ticas feitas durante "${m3Name}".` : `A mascote ${mascot} apresenta o desafio disparador conectando a compet\xEAncia ${targetCode} (${compDesc}) ao repert\xF3rio j\xE1 dominado pelo grupo.`;
  const defaultStep2 = isMomento4 ? `Em duplas produtivas, cada estudante formula uma pergunta-chave ou mini-desafio sobre "${m3Name}" para o colega resolver e explicar o racioc\xEDnio (checagem de evid\xEAncia para ${zdpNextSummary}).` : `Os estudantes realizam a investiga\xE7\xE3o pr\xE1tica em agrupamento produtivo (${levelDistSummary}) manipulando os recursos concretos com media\xE7\xE3o ativa do professor.`;
  const defaultStep3 = isMomento4 ? `O professor consolida os conceitos centrais na lousa e realiza o check-in formativo individual, registrando as evid\xEAncias no Portf\xF3lio do Aluno.` : `Cada estudante registra sua s\xEDntese autoral e o professor valida as evid\xEAncias de avan\xE7o na compet\xEAncia ${targetCode}.`;
  const finalName = generatedActivity?.Nome_da_Atividade || defaultActName;
  const finalResumo = generatedActivity?.Resumo || generatedActivity?.resumo || defaultResumo;
  const finalPrep = generatedActivity?.Preparacao || generatedActivity?.Prepara\u00E7\u00E3o || generatedActivity?.preparacao || defaultPrep;
  const finalObj = generatedActivity?.Objetivo || generatedActivity?.objetivo || generatedActivity?.Objetivos_da_Atividade || finalResumo;
  const rawStep1 = generatedActivity?.Etapa_1_da_Atividade || generatedActivity?.Momento_1_da_Atividade || generatedActivity?.["Momento 1 da Atividade"] || generatedActivity?.momento_1_atividade || defaultStep1;
  const rawStep2 = generatedActivity?.Etapa_2_da_Atividade || generatedActivity?.Momento_2_da_Atividade || generatedActivity?.["Momento 2 da Atividade"] || generatedActivity?.momento_2_atividade || defaultStep2;
  const rawStep3 = generatedActivity?.Etapa_3_da_Atividade || generatedActivity?.Momento_3_da_Atividade || generatedActivity?.["Momento 3 da Atividade"] || generatedActivity?.momento_3_atividade || defaultStep3;
  const cleanStepInstruction = (text) => String(text || "").replace(/^(?:Etapa\s+\d+|(?:Primeir[oa]|Segund[oa]|Terceir[oa]|\d+[ºo°ªa])\s+(?:momento|etapa))[^:—\-–]*[:—\-–]\s*/i, "").trim();
  const executionSteps = [
    {
      stepNumber: 1,
      title: isMomento4 ? "Etapa 1 \u2014 Retomada Ativa" : "Etapa 1 \u2014 Contextualiza\xE7\xE3o e Disparador",
      durationMinutes: Math.max(3, Math.round(targetDuration * 0.25)),
      instruction: cleanStepInstruction(rawStep1) || defaultStep1
    },
    {
      stepNumber: 2,
      title: isMomento4 ? "Etapa 2 \u2014 Din\xE2mica de Fixa\xE7\xE3o e Evid\xEAncias ZDP" : "Etapa 2 \u2014 Investiga\xE7\xE3o Pr\xE1tica e Colaborativa",
      durationMinutes: Math.max(5, Math.round(targetDuration * 0.5)),
      instruction: cleanStepInstruction(rawStep2) || defaultStep2
    },
    {
      stepNumber: 3,
      title: isMomento4 ? "Etapa 3 \u2014 Sistematiza\xE7\xE3o e Registro no Portf\xF3lio" : "Etapa 3 \u2014 S\xEDntese e Verifica\xE7\xE3o Formativa",
      durationMinutes: Math.max(3, targetDuration - Math.round(targetDuration * 0.75)),
      instruction: cleanStepInstruction(rawStep3) || defaultStep3
    }
  ];
  const cleanDescription = finalResumo || finalObj;
  const finalRegistroPortfolio = isMomento4 ? generatedActivity?.Registro_no_Portfolio || generatedActivity?.registro_portfolio || `Registro e Avalia\xE7\xE3o no Portf\xF3lio do Aluno: Cada estudante elabora sua s\xEDntese autoral e arquiva a produ\xE7\xE3o no seu caderno/pasta individual de Portf\xF3lio. O professor verifica o dom\xEDnio de ${zdpNextSummary}.` : "";
  const finalMats = isMomento4 ? generatedActivity?.Materiais || 'Caderno de Portf\xF3lio do Aluno, fichas de registro autoral, cart\xF5es de perguntas para din\xE2mica "escrever para o outro responder", post-its coloridos, canetas/l\xE1pis, lousa da sala' : matsStr;
  const mediaResources = extractMediaResources(cleanDescription, finalMats);
  const responseItem = {
    ID: actId,
    id: actId,
    "Skil ID": isMomento4 ? m3Code : targetCode,
    Skil_ID: isMomento4 ? m3Code : targetCode,
    skill_code: isMomento4 ? m3Code : targetCode,
    Compet\u00EAncia: isMomento4 ? m3Code : targetCode,
    Competencia: isMomento4 ? m3Code : targetCode,
    competency_code: isMomento4 ? m3Code : targetCode,
    competencies: safeAiPayload.zdpNextSkills,
    "Descri\xE7\xE3o da compet\xEAncia": isMomento4 ? `Revis\xE3o e consolida\xE7\xE3o da atividade "${m3Name}".` : compDesc,
    Descricao_da_competencia: isMomento4 ? `Revis\xE3o e consolida\xE7\xE3o da atividade "${m3Name}".` : compDesc,
    "Nome da Atividade": finalName,
    Nome_da_Atividade: finalName,
    name: finalName,
    title: finalName,
    activity_name: finalName,
    Objetivo: finalObj,
    objetivo: finalObj,
    "Objetivos da Atividade": finalObj,
    Objetivos_da_Atividade: finalObj,
    detailed_description: cleanDescription,
    description: cleanDescription,
    "Descri\xE7\xE3o da Atividade": cleanDescription,
    descricao_atividade: cleanDescription,
    Resumo: finalResumo,
    resumo: finalResumo,
    Prepara\u00E7\u00E3o: finalPrep,
    preparacao: finalPrep,
    "Prepara\xE7\xE3o pr\xE9via": finalPrep,
    "Momento 1 da Atividade": executionSteps[0].instruction,
    momento_1_atividade: executionSteps[0].instruction,
    "Momento 2 da Atividade": executionSteps[1].instruction,
    momento_2_atividade: executionSteps[1].instruction,
    "Momento 3 da Atividade": executionSteps[2].instruction,
    momento_3_atividade: executionSteps[2].instruction,
    execution_steps: executionSteps,
    momentos_detalhados: executionSteps.map((st) => ({
      title: st.title,
      text: st.instruction
    })),
    mediaResources,
    media_resources: mediaResources,
    Materiais: finalMats,
    materials: finalMats.split(",").map((s) => s.trim()),
    registro_portfolio: finalRegistroPortfolio,
    Registro_no_Portfolio: finalRegistroPortfolio,
    "Dura\xE7\xE3o sugerida": targetDuration,
    Duracao_sugerida: targetDuration,
    suggested_duration_minutes: targetDuration,
    duration_minutes: targetDuration,
    "Quantidade de alunos": generatedActivity?.Quantidade_de_alunos || (safeAiPayload.studentCount <= 2 ? "Dupla produtiva ZDP" : `Agrupamento produtivo (${safeAiPayload.studentCount} alunos)`),
    Quantidade_de_alunos: generatedActivity?.Quantidade_de_alunos || (safeAiPayload.studentCount <= 2 ? "Dupla produtiva ZDP" : `Agrupamento produtivo (${safeAiPayload.studentCount} alunos)`),
    target_group_size: generatedActivity?.Quantidade_de_alunos || (safeAiPayload.studentCount <= 2 ? "Dupla produtiva ZDP" : `Agrupamento produtivo (${safeAiPayload.studentCount} alunos)`),
    Momento_alocado: targetMoment,
    Trilha: targetTrack,
    track: targetTrack,
    Nivel: primaryZdpLevel,
    "N\xEDvel": primaryZdpLevel,
    required_level: primaryZdpLevel,
    Links: "",
    links: "",
    Scaffolding: generatedActivity?.Scaffolding || `Pistas visuais estruturadas e tutoria entre pares baseadas em ${m3Name}.`,
    scaffolding: generatedActivity?.Scaffolding || `Pistas visuais estruturadas e tutoria entre pares baseadas em ${m3Name}.`,
    Challenge: generatedActivity?.Challenge || `Extens\xE3o cognitiva e formula\xE7\xE3o de novo problema correlato a ${m3Name}.`,
    challenge: generatedActivity?.Challenge || `Extens\xE3o cognitiva e formula\xE7\xE3o de novo problema correlato a ${m3Name}.`,
    Mascote: mascot,
    created_by_ai: isCreatedByAi,
    usedFallback,
    fallbackReason: usedFallback ? fallbackReason : void 0,
    zdp_context: {
      selected_student_count: safeAiPayload.studentCount,
      level_distribution: safeAiPayload.levelDistribution,
      zdp_next_skills: safeAiPayload.zdpNextSkills
    },
    articulated_skills: safeAiPayload.zdpNextSkills,
    articulated_competencies: safeAiPayload.zdpNextSkills.map((code, idx) => ({
      code,
      name: isMomento4 && idx === 0 ? `Revis\xE3o de ${m3Name}` : `${code}`,
      role: idx === 0 ? "focal" : "apoio",
      differentiation_note: isMomento4 ? "Revis\xE3o, memoriza\xE7\xE3o e registro autoral vinculado ao Momento 3" : "Compet\xEAncia ZDP (N+1) dos alunos selecionados"
    }))
  };
  res.json(responseItem);
});
app.get("/api/activities/custom", requireAuth, requireSchoolScope, (req, res) => {
  const scope = req.schoolScope;
  const track = typeof req.query.track === "string" ? req.query.track.trim() : void 0;
  const items = repo.getCustomActivities(scope.isGlobalAdmin ? "*" : scope.schoolId, track);
  res.json({ items, total: items.length });
});
app.post(
  "/api/activities/custom",
  requireAuth,
  requireWriteAccess,
  requireSchoolScope,
  (req, res) => {
    const parsed = CustomActivityWriteSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: "Dados inv\xE1lidos para salvar atividade no acervo da escola.",
        details: parsed.error.issues
      });
    }
    const user = req.authUser;
    const scope = req.schoolScope;
    const data = parsed.data;
    const schoolId = scope.isGlobalAdmin ? resolveUserSchoolId(user) : scope.schoolId;
    const materialsStr = Array.isArray(data.materials) ? data.materials.join(", ") : String(data.materials || "");
    const executionSteps = Array.isArray(data.execution_steps) && data.execution_steps.length > 0 ? data.execution_steps : Array.isArray(data.step_by_step) && data.step_by_step.length > 0 ? data.step_by_step.map((stepText, idx) => {
      const norm = normalizeStepTitleToEtapa(`Etapa ${idx + 1}`, idx + 1);
      return {
        stepNumber: idx + 1,
        title: norm.title,
        instruction: String(stepText).replace(/^Etapa\s+\d+\s*[:—\-–]?\s*/i, "").trim()
      };
    }) : [
      {
        stepNumber: 1,
        title: "Etapa 1 \u2014 Desenvolvimento Pr\xE1tico",
        instruction: data.description || data.title
      }
    ];
    const mediaResources = Array.isArray(data.media_resources) && data.media_resources.length > 0 ? data.media_resources : extractMediaResources(data.links, data.description, materialsStr);
    const record = {
      id: data.id || `ACT-SCHOOL-${Date.now()}-${crypto3.randomBytes(2).toString("hex").toUpperCase()}`,
      school_id: schoolId,
      created_by_user_id: user.id,
      created_by_name: user.name,
      created_at: (/* @__PURE__ */ new Date()).toISOString(),
      track: data.track,
      skill_code: data.skill_code,
      skill_name: data.skill_name || data.skill_code,
      title: data.title,
      description: data.description || data.title,
      materials: materialsStr,
      duration_minutes: data.duration_minutes,
      required_level: data.required_level,
      target_group_size: data.target_group_size,
      execution_steps: executionSteps,
      scaffolding: data.scaffolding,
      challenge: data.challenge,
      links: data.links || (mediaResources[0]?.url ?? ""),
      media_resources: mediaResources,
      requires_printable_sheet: typeof data.requires_printable_sheet === "boolean" ? data.requires_printable_sheet : detectRequiresPrintableSheet(data.title, data.description, materialsStr),
      created_by_ai: data.created_by_ai
    };
    const saved = repo.saveCustomActivity(record);
    repo.appendAuditLog({
      actor_user_id: user.id,
      actor_role: user.role,
      actor_email: user.email,
      school_id: schoolId,
      action: "CUSTOM_ACTIVITY_SAVED",
      resource_type: "custom_activity",
      resource_id: saved.id,
      ip_address: req.ip,
      metadata: {
        track: saved.track,
        skill_code: saved.skill_code,
        created_by_ai: saved.created_by_ai
      }
    });
    return res.status(201).json(saved);
  }
);
app.get("/api/lesson-plans", requireAuth, requireSchoolScope, (req, res) => {
  const { class_id, track, view } = req.query;
  const scope = req.schoolScope;
  if (class_id && typeof class_id === "string" && !scope.isGlobalAdmin && !scope.allowedClassIds.has(class_id)) {
    return res.status(403).json({
      error: "Acesso negado (403 Forbidden): voc\xEA n\xE3o possui escopo para consultar planos de aula desta turma."
    });
  }
  const now = /* @__PURE__ */ new Date();
  const currentYM = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  let plans = repo.getLessonPlans().filter((p) => scope.isGlobalAdmin || scope.allowedClassIds.has(p.class_id)).map((p) => {
    const hydrated = hydrateLessonPlan(p);
    const planYM = (hydrated.date || "").substring(0, 7);
    const isPastMonth = planYM ? planYM < currentYM : false;
    return {
      ...hydrated,
      archived: isPastMonth,
      archive_status: isPastMonth ? "auto_archived" : "active"
    };
  });
  if (class_id) {
    plans = plans.filter((p) => p.class_id === class_id);
  }
  if (track) {
    plans = plans.filter((p) => p.primary_track === track);
  }
  if (view === "current_month") {
    plans = plans.filter((p) => !p.archived);
  } else if (view === "archived") {
    plans = plans.filter((p) => p.archived);
  }
  plans.sort((a, b) => (a.date || "").localeCompare(b.date || ""));
  res.json(plans);
});
app.post("/api/lesson-plans", requireAuth, requireWriteAccess, requireSchoolScope, (req, res) => {
  const scope = req.schoolScope;
  const currentUser = req.authUser;
  const parsed = LessonPlanWriteSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: parsed.error.issues[0]?.message || "Payload de plano de aula inv\xE1lido.",
      details: parsed.error.issues
    });
  }
  const planData = parsed.data;
  const targetClassId = planData.class_id || Array.from(scope.allowedClassIds)[0] || repo.getClasses()[0]?.id || "class-1";
  if (!scope.isGlobalAdmin && !scope.allowedClassIds.has(targetClassId)) {
    return res.status(403).json({
      error: "Acesso negado (403 Forbidden): voc\xEA n\xE3o possui escopo para criar ou alterar planos de aula desta turma."
    });
  }
  const invalidStudentId = (planData.target_student_ids || []).find((sid) => {
    const st = repo.findStudentById(sid);
    return !st || !scope.isGlobalAdmin && !scope.allowedClassIds.has(st.class_id);
  });
  if (invalidStudentId) {
    return res.status(403).json({
      error: `Acesso negado (403 Forbidden): o estudante '${invalidStudentId}' n\xE3o pertence ao seu escopo de turmas.`
    });
  }
  const defaultMoments = {
    moment1: {
      moment: 1,
      moment_name: "Momento 1: Prepara\xE7\xE3o do Ambiente e Materiais",
      activity_name: "Organiza\xE7\xE3o do Espa\xE7o e Materiais Concretos",
      duration_minutes: 10,
      description: "Organiza\xE7\xE3o da sala em ilhas colaborativas e prepara\xE7\xE3o dos recursos."
    },
    moment2: {
      moment: 2,
      moment_name: "Momento 2: Acolhimento e Engajamento",
      activity_name: "Desafio Disparador e Acolhida Socioemocional",
      duration_minutes: 15,
      description: "Acolhimento da turma com o mascote mediador e levantamento de hip\xF3teses."
    },
    moment3: {
      moment: 3,
      moment_name: "Momento 3: Laborat\xF3rio Pr\xE1tico & Concreto",
      activity_name: "Investiga\xE7\xE3o Ativa e ZDP",
      duration_minutes: 40,
      description: "Trabalho pr\xE1tico focal em duplas heterog\xEAneas de aprendizagem com media\xE7\xE3o."
    },
    moment4: {
      moment: 4,
      moment_name: "Momento 4: Revis\xE3o e Sistematiza\xE7\xE3o Coletiva",
      activity_name: "Mural das Descobertas e Fechamento",
      duration_minutes: 15,
      description: "S\xEDntese coletiva no quadro e registro de evid\xEAncias no portf\xF3lio."
    }
  };
  const resolvedMoments = planData.moments ? {
    moment1: { ...defaultMoments.moment1, ...planData.moments.moment1, moment: 1 },
    moment2: { ...defaultMoments.moment2, ...planData.moments.moment2, moment: 2 },
    moment3: { ...defaultMoments.moment3, ...planData.moments.moment3, moment: 3 },
    moment4: { ...defaultMoments.moment4, ...planData.moments.moment4, moment: 4 }
  } : defaultMoments;
  const momentsSum = (Number(resolvedMoments.moment1.duration_minutes) || 0) + (Number(resolvedMoments.moment2.duration_minutes) || 0) + (Number(resolvedMoments.moment3.duration_minutes) || 0) + (Number(resolvedMoments.moment4.duration_minutes) || 0);
  const totalDuration = Number(planData.total_duration_minutes ?? momentsSum) || momentsSum;
  if (totalDuration > 90 || momentsSum > 90) {
    return res.status(400).json({
      error: `A dura\xE7\xE3o total do plano (${Math.max(totalDuration, momentsSum)} min) excede o limite m\xE1ximo permitido de 90 minutos (01:30h). Ajuste o tempo das atividades antes de salvar.`
    });
  }
  const currentYear = (/* @__PURE__ */ new Date()).getFullYear();
  const resolvedTeacherId = planData.teacher_id && scope.isGlobalAdmin ? planData.teacher_id : currentUser.id;
  const targetPlanId = planData.id || `plan-${Date.now()}`;
  const existingPlan = repo.findLessonPlanById(targetPlanId);
  if (existingPlan && !scope.isGlobalAdmin && !scope.allowedClassIds.has(existingPlan.class_id)) {
    return res.status(403).json({
      error: "Acesso negado (403 Forbidden): voc\xEA n\xE3o possui permiss\xE3o para sobrescrever este plano de aula."
    });
  }
  const rawPlan = {
    id: targetPlanId,
    title: planData.title || "Plano de Aula Modular ZDP",
    class_id: targetClassId,
    class_name: planData.class_name || "Turma Ativa",
    teacher_id: resolvedTeacherId,
    teacher_name: currentUser.name,
    date: planData.date || (/* @__PURE__ */ new Date()).toISOString().split("T")[0],
    week_range: planData.week_range || `Semana ${Math.ceil((/* @__PURE__ */ new Date()).getDate() / 7)} (${currentYear})`,
    target_student_ids: planData.target_student_ids || [],
    target_student_names: planData.target_student_names || [],
    primary_track: planData.primary_track || "Leitura",
    target_skills: planData.target_skills.length > 0 ? planData.target_skills : ["L1"],
    total_duration_minutes: totalDuration,
    moments: resolvedMoments,
    general_notes: planData.general_notes || "",
    google_sheets_url: planData.google_sheets_url,
    google_sheets_synced: Boolean(planData.google_sheets_url),
    checkins: existingPlan?.checkins || [],
    last_checkin_at: existingPlan?.last_checkin_at,
    created_at: existingPlan?.created_at || (/* @__PURE__ */ new Date()).toISOString()
  };
  const savedPlan = repo.saveLessonPlan(rawPlan);
  res.status(201).json(savedPlan);
});
app.delete("/api/lesson-plans/:id", requireAuth, requireWriteAccess, requireSchoolScope, (req, res) => {
  const { id } = req.params;
  const scope = req.schoolScope;
  const existing = repo.findLessonPlanById(id);
  if (!existing) {
    return res.status(404).json({ error: "Plano de aula n\xE3o encontrado." });
  }
  if (!scope.isGlobalAdmin && !scope.allowedClassIds.has(existing.class_id)) {
    return res.status(403).json({
      error: "Acesso negado (403 Forbidden): voc\xEA n\xE3o possui permiss\xE3o para excluir um plano de aula de outra escola ou turma."
    });
  }
  const deleted = repo.deleteLessonPlan(id);
  res.json({ message: "Plano de aula exclu\xEDdo com sucesso.", deleted });
});
app.post(
  "/api/lesson-plans/:planId/checkin",
  requireAuth,
  requireWriteAccess,
  requireSchoolScope,
  (req, res) => {
    const currentUser = req.authUser;
    const scope = req.schoolScope;
    const roleUpper = String(currentUser.role || "").toUpperCase();
    if (currentUser.isExternalGuest || roleUpper === "ALUNO" || roleUpper === "STUDENT") {
      return res.status(403).json({
        error: "Acesso negado (HTTP 403 Forbidden): o check-in formativo de aula \xE9 bloqueado para contas de Professor Convidado ou perfil Aluno.",
        isGuestBlocked: Boolean(currentUser.isExternalGuest)
      });
    }
    const planId = String(req.params.planId || "").trim();
    const existingPlan = repo.findLessonPlanById(planId);
    if (!existingPlan) {
      return res.status(404).json({
        error: `Plano de aula "${planId}" n\xE3o encontrado.`
      });
    }
    if (!scope.isGlobalAdmin && !scope.allowedClassIds.has(existingPlan.class_id)) {
      return res.status(403).json({
        error: "Acesso negado (HTTP 403 Forbidden \u2014 Escopo Escolar): voc\xEA n\xE3o possui permiss\xE3o para registrar check-in neste plano de aula."
      });
    }
    const parsed = LessonPlanCheckinSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || "Payload inv\xE1lido para check-in formativo da aula.",
        details: parsed.error.flatten()
      });
    }
    const { presentStudentIds, masteredByStudent, teacherObservation, completedAt } = parsed.data;
    const uniquePresentIds = Array.from(new Set(presentStudentIds));
    const presentSet = new Set(uniquePresentIds);
    const referencedStudentIds = Array.from(
      /* @__PURE__ */ new Set([...uniquePresentIds, ...Object.keys(masteredByStudent)])
    );
    for (const sid of referencedStudentIds) {
      const student = repo.findStudentById(sid);
      if (!student) {
        return res.status(404).json({
          error: `Estudante "${sid}" n\xE3o encontrado no reposit\xF3rio.`
        });
      }
      if (!scope.isGlobalAdmin && !scope.allowedClassIds.has(student.class_id)) {
        return res.status(403).json({
          error: `Acesso negado (HTTP 403 Forbidden \u2014 Escopo Escolar): o estudante "${sid}" n\xE3o pertence \xE0 sua escola ou turmas autorizadas.`
        });
      }
    }
    const normalizedCompletedAt = completedAt && !Number.isNaN(Date.parse(completedAt)) ? new Date(completedAt).toISOString() : (/* @__PURE__ */ new Date()).toISOString();
    const sanitizedMasteredByStudent = {};
    const updatedStudents = [];
    for (const studentId of uniquePresentIds) {
      const student = repo.findStudentById(studentId);
      if (!student) continue;
      const existingNormalized = Array.from(
        new Set(
          (student.mastered_skills || []).map((code) => normalizeSkillCode(String(code || ""))).filter(Boolean)
        )
      );
      const existingSet = new Set(existingNormalized);
      const submittedForStudent = Array.from(
        new Set(
          (masteredByStudent[studentId] || []).map((code) => normalizeSkillCode(String(code || ""))).filter(Boolean)
        )
      );
      sanitizedMasteredByStudent[studentId] = submittedForStudent;
      const newlyMasteredSkills = submittedForStudent.filter((code) => !existingSet.has(code));
      const mergedMasteredSkills = Array.from(
        /* @__PURE__ */ new Set([...existingNormalized, ...submittedForStudent])
      );
      const savedStudent = repo.saveStudent({
        ...student,
        mastered_skills: mergedMasteredSkills
      });
      updatedStudents.push({
        studentId: savedStudent.id,
        studentName: savedStudent.name,
        newlyMasteredSkills,
        masteredSkills: savedStudent.mastered_skills
      });
    }
    const checkinRecord = {
      id: `checkin-${Date.now()}-${crypto3.randomBytes(3).toString("hex")}`,
      plan_id: existingPlan.id,
      class_id: existingPlan.class_id,
      teacher_id: currentUser.id,
      teacher_name: currentUser.name,
      present_student_ids: Array.from(presentSet),
      mastered_by_student: sanitizedMasteredByStudent,
      teacher_observation: teacherObservation || "",
      completed_at: normalizedCompletedAt,
      created_at: (/* @__PURE__ */ new Date()).toISOString()
    };
    const updatedPlan = repo.saveLessonPlan({
      ...existingPlan,
      checkins: [checkinRecord, ...existingPlan.checkins || []],
      last_checkin_at: normalizedCompletedAt
    });
    const targetClass = repo.findClassById(existingPlan.class_id);
    const totalNewSkillsCount = updatedStudents.reduce(
      (sum, item) => sum + item.newlyMasteredSkills.length,
      0
    );
    const auditEntry = repo.appendAuditLog({
      actor_user_id: currentUser.id,
      actor_role: currentUser.role,
      actor_email: currentUser.email,
      school_id: targetClass?.school_id || repo.resolveUserSchoolId(currentUser),
      action: "LESSON_CHECKIN_SUBMITTED",
      resource_type: "lesson_plan",
      resource_id: existingPlan.id,
      ip_address: getRequestIp(req),
      metadata: {
        checkinId: checkinRecord.id,
        classId: existingPlan.class_id,
        presentStudentCount: uniquePresentIds.length,
        newlyMasteredSkillsCount: totalNewSkillsCount,
        completedAt: normalizedCompletedAt
      }
    });
    return res.status(201).json({
      message: "Check-in formativo registrado com sucesso.",
      checkin: checkinRecord,
      lessonPlan: updatedPlan,
      updatedStudents,
      auditLogId: auditEntry.id
    });
  }
);
app.get("/api/audit-logs", requireAuth, requireSchoolScope, (req, res) => {
  const currentUser = req.authUser;
  const scope = req.schoolScope;
  const roleUpper = String(currentUser.role || "").toUpperCase();
  if (!scope.isGlobalAdmin && roleUpper !== "DIRETOR") {
    return res.status(403).json({
      error: "Acesso negado (HTTP 403 Forbidden \u2014 LGPD): A consulta de logs de auditoria \xE9 restrita a administradores e diretores escolares."
    });
  }
  const limitParam = Math.min(Math.max(Number(req.query.limit) || 100, 1), 500);
  const actionParam = typeof req.query.action === "string" && req.query.action.trim() ? req.query.action.trim() : void 0;
  const schoolFilter = scope.isGlobalAdmin ? typeof req.query.school_id === "string" && req.query.school_id.trim() ? req.query.school_id.trim() : void 0 : scope.schoolId;
  const logs = repo.getAuditLogs({
    school_id: schoolFilter,
    action: actionParam,
    limit: limitParam
  });
  return res.json(logs);
});
app.post("/api/planner/generate-moment-activity", requireAuth, requireWriteAccess, requireSchoolScope, async (req, res) => {
  try {
    const scope = req.schoolScope;
    const { moment, skill_code, student_ids, max_duration, custom_prompt } = req.body;
    const momentNum = Number(moment) || 3;
    const normalizedCode = normalizeSkillCode(String(skill_code || "")) || String(skill_code || "");
    const targetComp = ATIVA_COMPETENCY_TREE.find((c) => c.code === normalizedCode || c.code === skill_code) || ATIVA_COMPETENCY_TREE[1];
    const duration = Math.min(Math.max(Number(max_duration) || (momentNum === 2 ? 15 : 40), 5), 50);
    const allStudents = repo.getStudents();
    const scopedStudents = allStudents.filter(
      (s) => (scope.isGlobalAdmin || scope.allowedClassIds.has(s.class_id)) && (!Array.isArray(student_ids) || student_ids.length === 0 || student_ids.includes(s.id))
    );
    const safeAiPayload = anonymizeForAI({
      students: scopedStudents,
      competencyCodes: [targetComp.code],
      track: targetComp.track,
      customPrompt: typeof custom_prompt === "string" ? custom_prompt : "",
      fallbackLevels: [targetComp.level],
      knownStudentNames: allStudents.map((s) => s.name)
    });
    const momentDirectives = momentNum === 1 ? "MOMENTO 1: Acolhimento e Engajamento (Recepcionar os alunos, 5 a 15 min). Atividades curtas, din\xE2micas de recep\xE7\xE3o, roda de boas-vindas, checagem de clima emocional e enigma disparador com mascote." : momentNum === 2 ? "MOMENTO 2: Habilidades para a Vida (Trabalhar as atividades socioemocionais, 10 a 20 min). Atividades focadas em compet\xEAncias socioemocionais, autorregula\xE7\xE3o, empatia, escuta ativa e acordos de conviv\xEAncia." : momentNum === 4 ? "MOMENTO 4: Revis\xE3o e Sistematiza\xE7\xE3o (10 a 20 min). Memorizar e registrar no portf\xF3lio as atividades trabalhadas durante o Laborat\xF3rio, s\xEDntese coletiva no quadro, di\xE1rio de bordo e celebra\xE7\xE3o." : "MOMENTO 3: Laborat\xF3rio (30 a 50 min). Trabalho focal intensivo nas compet\xEAncias da trilha, investiga\xE7\xE3o pr\xE1tica e concreta com materiais manipulativos, andaimes (scaffolding) e desafio ampliado.";
    const momentNames = {
      1: "Momento 1 - Acolhimento e Engajamento",
      2: "Momento 2 - Habilidades para a Vida",
      3: "Momento 3 - Laborat\xF3rio",
      4: "Momento 4 - Revis\xE3o e Sistematiza\xE7\xE3o"
    };
    const systemInstruction = `Voc\xEA \xE9 o Motor de IA do Planejador ZDP da Plataforma ATIVA, fundamentado em Lev Vygotsky e na BNCC.
Sua miss\xE3o \xE9 gerar uma atividade pedag\xF3gica in\xE9dita, detalhada e modular para o ${momentDirectives}.
Dura\xE7\xE3o m\xE1xima permitida para esta atividade: ${duration} minutos.
Responda EXCLUSIVAMENTE em formato JSON com o schema:
{
  "name": "Nome da Atividade",
  "objectives": "Objetivos claros de aprendizagem",
  "materials": ["item 1", "item 2"],
  "suggested_duration_minutes": ${duration},
  "target_group_size": "Duplas colaborativas ou pequenos grupos",
  "detailed_description": "Descri\xE7\xE3o detalhada de como o professor e os alunos executam",
  "step_by_step": ["Passo 1", "Passo 2", "Passo 3"],
  "scaffolding": "Estrat\xE9gia de apoio para quem ainda n\xE3o domina",
  "challenge": "Estrat\xE9gia de desafio ampliado para quem j\xE1 domina"
}`;
    const promptText = `Crie uma atividade in\xE9dita para o Momento ${momentNum} da aula (DADOS ANONIMIZADOS - LGPD Art. 14):
- Compet\xEAncia: ${safeAiPayload.competencyCodes[0]} - ${targetComp.name}
- Trilha: ${safeAiPayload.track}
- N\xEDvel ZDP dos estudantes: ${safeAiPayload.zdpLevels.join(", ")}
- Faixa Et\xE1ria Aproximada: ${safeAiPayload.ageRangeLabel}
- Quantidade de Alunos: ${safeAiPayload.studentCount}
- Instru\xE7\xF5es adicionais: ${safeAiPayload.sanitizedCustomPrompt || "Atividade l\xFAdica, pr\xE1tica e interativa"}.`;
    let fallbackReason = "";
    if (process.env.GEMINI_API_KEY) {
      try {
        const response = await ai.models.generateContent({
          model: "gemini-2.5-flash",
          contents: promptText,
          config: {
            systemInstruction,
            responseMimeType: "application/json",
            temperature: 0.7
          }
        });
        const parsed = JSON.parse(response.text || "{}");
        const activityResult = {
          id: `gen-m${momentNum}-${Date.now()}`,
          competency_code: targetComp.code,
          competency_name: targetComp.name,
          track: targetComp.track,
          level: targetComp.level,
          name: parsed.name || `Atividade de ${targetComp.name}`,
          moment: momentNum,
          moment_name: momentNames[momentNum] || `Momento ${momentNum}`,
          suggested_duration_minutes: parsed.suggested_duration_minutes || duration,
          target_group_size: parsed.target_group_size || "Duplas colaborativas",
          objectives: parsed.objectives || targetComp.objective,
          materials: parsed.materials || ["Cartelas ATIVA", "Material concreto"],
          detailed_description: parsed.detailed_description || targetComp.description,
          step_by_step: parsed.step_by_step || ["Etapa 1 \u2014 Apresenta\xE7\xE3o da proposta", "Etapa 2 \u2014 Pr\xE1tica em pares", "Etapa 3 \u2014 Fechamento"],
          scaffolding: parsed.scaffolding || "Pistas visuais e media\xE7\xE3o individualizada.",
          challenge: parsed.challenge || "Formula\xE7\xE3o de novos problemas e tutoria.",
          mascot: targetComp.track === "Matem\xE1tica" ? "Cl\xE9o" : targetComp.track === "Habilidades para a Vida" ? "Garu" : "Guima",
          created_by_ai: true,
          usedFallback: false
        };
        return res.json(activityResult);
      } catch (aiErr) {
        console.warn("[Gemini AI /api/planner/generate-moment-activity] Falha na chamada ao Gemini, aplicando fallback expl\xEDcito:", aiErr);
        fallbackReason = aiErr?.message || "Falha na chamada ao modelo Gemini 2.5 Flash";
      }
    } else {
      fallbackReason = "GEMINI_API_KEY n\xE3o configurada no ambiente do servidor";
    }
    const fallbackResult = {
      id: `gen-fallback-m${momentNum}-${Date.now()}`,
      competency_code: targetComp.code,
      competency_name: targetComp.name,
      track: targetComp.track,
      level: targetComp.level,
      name: momentNum === 2 ? `Desafio Disparador: O Segredo de ${targetComp.name}` : `Laborat\xF3rio Ativo de ${targetComp.name}`,
      moment: momentNum,
      moment_name: momentNames[momentNum] || `Momento ${momentNum}`,
      suggested_duration_minutes: duration,
      target_group_size: "Duplas colaborativas de ZDP heterog\xEAnea",
      objectives: `Desenvolver e consolidar a compet\xEAncia ${targetComp.code} de forma pr\xE1tica e colaborativa.`,
      materials: ["Cart\xF5es ilustrados ATIVA", "Material manipul\xE1vel concreto", "Ficha de registro de hip\xF3teses"],
      detailed_description: `Atividade investigativa elaborada para o Momento ${momentNum}. Os alunos trabalham em duplas articulando hip\xF3teses com media\xE7\xE3o do professor e apoio do mascote mediador.`,
      step_by_step: [
        "Etapa 1 \u2014 Apresenta\xE7\xE3o do desafio com o mascote mediador.",
        "Etapa 2 \u2014 Investiga\xE7\xE3o em pares com material manipulativo.",
        "Etapa 3 \u2014 Valida\xE7\xE3o da solu\xE7\xE3o e registro coletivo."
      ],
      scaffolding: "Reduzir a complexidade inicial e fornecer apoio com pistas visuais escalonadas.",
      challenge: "Desafiar a criar uma varia\xE7\xE3o do problema para a dupla vizinha resolver.",
      mascot: targetComp.track === "Matem\xE1tica" ? "Cl\xE9o" : targetComp.track === "Habilidades para a Vida" ? "Garu" : "Guima",
      created_by_ai: false,
      usedFallback: true,
      fallbackReason
    };
    return res.json(fallbackResult);
  } catch (err) {
    console.error("Erro ao gerar atividade por momento:", err);
    res.status(500).json({ error: "Erro ao gerar atividade.", details: err.message });
  }
});
app.post("/api/adaptive-test/start", requireAuth, requireSchoolScope, (req, res) => {
  const scope = req.schoolScope;
  const currentUser = req.authUser;
  if (currentUser.isExternalGuest) {
    return res.status(403).json({
      error: "Acesso negado (403 Forbidden): contas em modo Professor Convidado (somente leitura) n\xE3o podem iniciar avalia\xE7\xF5es.",
      isGuestBlocked: true
    });
  }
  const { assessment_id, student_id, track } = req.body;
  const targetStudent = repo.findStudentById(String(student_id || ""));
  if (targetStudent && !scope.isGlobalAdmin && !scope.allowedClassIds.has(targetStudent.class_id)) {
    return res.status(403).json({
      error: "Acesso negado (403 Forbidden): este estudante n\xE3o pertence ao seu escopo de escola ou turma."
    });
  }
  const targetTrack = track || "Leitura";
  const matchedAssessment = assessment_id ? repo.findAssessmentById(String(assessment_id)) : void 0;
  if (matchedAssessment && !scope.isGlobalAdmin && matchedAssessment.class_id && !scope.allowedClassIds.has(matchedAssessment.class_id)) {
    return res.status(403).json({
      error: "Acesso negado (403 Forbidden): esta avalia\xE7\xE3o MAPA n\xE3o pertence \xE0 sua turma ou escola."
    });
  }
  const todayStr = (/* @__PURE__ */ new Date()).toISOString().split("T")[0];
  const userRole = String(currentUser.role || "").toUpperCase();
  const isStudentAttempt = userRole === "ALUNO" || userRole === "STUDENT" || req.body.isStudentAttempt;
  if (matchedAssessment && matchedAssessment.scheduled_date && isStudentAttempt) {
    if (matchedAssessment.scheduled_date !== todayStr) {
      return res.status(403).json({
        error: `Este MAPA foi programado para a data determinada ${matchedAssessment.scheduled_date}. O acesso para realizar a avalia\xE7\xE3o est\xE1 dispon\xEDvel apenas nesta data.`,
        isDateRestricted: true,
        scheduled_date: matchedAssessment.scheduled_date
      });
    }
    if (matchedAssessment.status === "Agendado") {
      repo.saveAssessment({
        ...matchedAssessment,
        status: "Em Andamento"
      });
    }
  }
  const existingSession = repo.findUnfinishedAdaptiveSession(
    String(student_id || ""),
    targetTrack,
    assessment_id ? String(assessment_id) : void 0
  );
  if (existingSession) {
    const orderedSkills = getOrderedSkillsForTrack(existingSession.track);
    const activeSkillCode = orderedSkills[existingSession.current_skill_index] || orderedSkills[0];
    const answeredIds = existingSession.history.map((h) => h.question_id);
    const question2 = getNextUnaskedQuestion(activeSkillCode, answeredIds, answeredIds.length);
    return res.json({ session: existingSession, question: question2, resumed: true });
  }
  const sessionId = `session-${Date.now()}`;
  const { session, question } = initializeAdaptiveSession({
    sessionId,
    assessmentId: assessment_id || "mapa-auto",
    student: targetStudent,
    track: targetTrack
  });
  repo.saveAdaptiveSession(session);
  res.json({ session, question, resumed: false });
});
app.post("/api/adaptive-test/answer", requireAuth, requireSchoolScope, (req, res) => {
  const scope = req.schoolScope;
  const currentUser = req.authUser;
  if (currentUser.isExternalGuest) {
    return res.status(403).json({
      error: "Acesso negado (403 Forbidden): contas em modo Professor Convidado (somente leitura) n\xE3o podem submeter respostas.",
      isGuestBlocked: true
    });
  }
  const { session_id, question_id, selected_option_id, student_id, track } = req.body;
  let session = session_id ? repo.getAdaptiveSessionById(String(session_id)) : void 0;
  if (!session) {
    const allStudents = repo.getStudents();
    const targetStudent2 = (student_id ? repo.findStudentById(String(student_id)) : void 0) || allStudents[0];
    if (targetStudent2 && !scope.isGlobalAdmin && !scope.allowedClassIds.has(targetStudent2.class_id)) {
      return res.status(403).json({
        error: "Acesso negado (403 Forbidden): este estudante n\xE3o pertence ao seu escopo de escola ou turma."
      });
    }
    const recovered = initializeAdaptiveSession({
      sessionId: session_id || `session-${Date.now()}`,
      assessmentId: "mapa-auto",
      student: targetStudent2,
      track: track || "Leitura"
    });
    session = repo.saveAdaptiveSession(recovered.session);
  }
  const targetStudent = repo.findStudentById(session.student_id);
  if (targetStudent && !scope.isGlobalAdmin && !scope.allowedClassIds.has(targetStudent.class_id)) {
    return res.status(403).json({
      error: "Acesso negado (403 Forbidden): este estudante n\xE3o pertence ao seu escopo de escola ou turma."
    });
  }
  const outcome = processAdaptiveAnswer(
    session,
    question_id,
    selected_option_id,
    targetStudent
  );
  repo.saveAdaptiveSession(outcome.session);
  let updatedStudent = targetStudent;
  if (outcome.isFinished && outcome.determinedZdp && targetStudent) {
    const normalizedMastered = normalizeSkillCode(outcome.determinedZdp.mastered_skill) || outcome.determinedZdp.mastered_skill;
    const newSkills = outcome.determinedZdp.mastered_skill.startsWith("Partindo") ? targetStudent.mastered_skills : Array.from(/* @__PURE__ */ new Set([...targetStudent.mastered_skills, normalizedMastered]));
    updatedStudent = repo.saveStudent({
      ...targetStudent,
      mastered_skills: newSkills,
      current_level: outcome.determinedZdp.new_level,
      last_assessment_score: outcome.determinedZdp.score
    });
  }
  res.json({
    ...outcome,
    updatedStudent
  });
});
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path3.resolve(__dirname3, "dist")));
    app.get("*", (_req, res) => {
      res.sendFile(path3.resolve(__dirname3, "dist", "index.html"));
    });
  }
  app.listen(PORT, () => {
    console.log(`\u{1F680} ATIVA Full-Stack Server rodando na porta ${PORT}`);
    console.log(`\u{1F4D6} Swagger API Docs dispon\xEDvel em: http://localhost:${PORT}/api/docs`);
  });
}
startServer();
export {
  activeSessions,
  requireAuth,
  requireRole,
  requireSchoolScope,
  requireWriteAccess
};
